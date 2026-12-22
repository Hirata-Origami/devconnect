/**
 * Ranks people for seats, projects for people, and people for people. Pure and explainable:
 * the same facts that move the score write the reason, so a suggestion can never claim
 * something that didn't count. Reasons use skill and role names only, never repo names.
 */
export type Band = "LEARNING" | "WORKING" | "STRONG" | "DEEP";

export interface Person {
  id: string;
  roles: string[];
  /** From GitHub. */
  skills: { name: string; band: Band }[];
  /** What they say they know. */
  tags: string[];
  availability: "LOOKING" | "OPEN" | "BUSY";
  timezone: string | null;
  hoursPerWeek: number | null;
}

export interface SeatNeed {
  role: string;
  skills: string[];
}

export interface ProjectNeed {
  id: string;
  stack: string[];
  hoursPerWeek: number | null;
  seats: SeatNeed[];
}

export interface Match {
  score: number;
  reason: string;
}

const BAND_WEIGHT: Record<Band, number> = { LEARNING: 0.5, WORKING: 1, STRONG: 2, DEEP: 3 };
const TAG_WEIGHT = 0.75;
const ROLE_WEIGHT = 4;
/** Below this a match is a coincidence (one shared common skill), so it isn't suggested. */
export const MIN_SCORE = 2;

export function listWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter(Boolean);

/** "Senior backend engineer" fills "backend"; "back" doesn't. */
export function roleFits(have: string, need: string): boolean {
  const generic = new Set([
    "engineer",
    "developer",
    "dev",
    "designer",
    "senior",
    "junior",
    "lead",
    "and",
  ]);
  const h = words(have);
  const n = words(need);
  if (h.join(" ") === n.join(" ")) return n.length > 0;
  const specific = n.filter((w) => !generic.has(w));
  return specific.length > 0 ? specific.every((w) => h.includes(w)) : n.some((w) => h.includes(w));
}

/** The person's skills that are in `wanted`, strongest first, each with its weight. */
export function overlap(
  person: Person,
  wanted: string[],
): { name: string; weight: number; proven: boolean }[] {
  const want = new Set(wanted.map((w) => w.toLowerCase()));
  const found = new Map<string, { name: string; weight: number; proven: boolean }>();
  for (const t of person.tags) {
    if (want.has(t.toLowerCase()))
      found.set(t.toLowerCase(), { name: t, weight: TAG_WEIGHT, proven: false });
  }
  for (const s of person.skills) {
    if (want.has(s.name.toLowerCase())) {
      found.set(s.name.toLowerCase(), { name: s.name, weight: BAND_WEIGHT[s.band], proven: true });
    }
  }
  return [...found.values()].sort((a, b) => b.weight - a.weight);
}

function fit(person: Person, project: ProjectNeed, seat: SeatNeed) {
  const role = person.roles.find((r) => roleFits(r, seat.role)) ?? null;
  // What the seat asks for counts in full; the rest of the stack counts half.
  const direct = overlap(person, seat.skills);
  const names = new Set(direct.map((d) => d.name.toLowerCase()));
  const nearby = overlap(person, project.stack).filter((o) => !names.has(o.name.toLowerCase()));
  let score = role ? ROLE_WEIGHT : 0;
  score += direct.reduce((n, o) => n + o.weight, 0) + nearby.reduce((n, o) => n + o.weight / 2, 0);
  if (score > 0) {
    if (person.availability === "LOOKING") score += 1;
    if (
      project.hoursPerWeek &&
      person.hoursPerWeek &&
      person.hoursPerWeek < project.hoursPerWeek / 2
    )
      score -= 1;
  }
  return { role, skills: [...direct, ...nearby].slice(0, 3), score };
}

function best(person: Person, project: ProjectNeed) {
  let top: (ReturnType<typeof fit> & { seat: SeatNeed }) | null = null;
  for (const seat of project.seats) {
    const f = fit(person, project, seat);
    if (!top || f.score > top.score) top = { ...f, seat };
  }
  return top && top.score >= MIN_SCORE ? top : null;
}

function evidence(
  skills: { name: string; proven: boolean }[],
  whose: "your" | "their",
): string | null {
  const proven = skills.filter((s) => s.proven).map((s) => s.name);
  if (proven.length) return `${whose} repos show ${listWords(proven)}`;
  if (skills.length)
    return `${whose === "your" ? "you know" : "they know"} ${listWords(skills.map((s) => s.name))}`;
  return null;
}

const sentence = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}.`;

/** Why this project suits the viewer. */
export function matchProject(viewer: Person, project: ProjectNeed): Match | null {
  const m = best(viewer, project);
  if (!m) return null;
  const proof = evidence(m.skills, "your");
  const parts = m.role
    ? [`needs ${m.seat.role}, which you do`, proof]
    : [proof, `it has an open ${m.seat.role} seat`];
  return { score: m.score, reason: sentence(parts.filter(Boolean).join(", and ")) };
}

/** Why this person suits one of the viewer's open seats. */
export function matchPerson(
  person: Person,
  project: ProjectNeed,
): (Match & { role: string }) | null {
  if (person.availability === "BUSY") return null;
  const m = best(person, project);
  if (!m) return null;
  const proof = evidence(m.skills, "their");
  const parts = [m.role ? `works in ${m.role}` : null, proof];
  return {
    score: m.score,
    role: m.seat.role,
    reason: sentence(parts.filter(Boolean).join(", and ")),
  };
}

/** Why the viewer might want to know this person. */
export function matchPeer(viewer: Person, other: Person, mutual: number): Match | null {
  const shared = overlap(other, [...viewer.skills.map((s) => s.name), ...viewer.tags]);
  const brings = other.roles.find((r) => !viewer.roles.some((v) => roleFits(v, r))) ?? null;
  const score =
    Math.min(
      shared.reduce((n, s) => n + s.weight, 0),
      6,
    ) +
    Math.min(mutual, 5) * 1.5 +
    (brings && shared.length ? 1 : 0) +
    (viewer.timezone && viewer.timezone === other.timezone ? 0.5 : 0);
  if (score < MIN_SCORE) return null;
  const parts = [
    mutual > 0 ? `you both know ${mutual} ${mutual === 1 ? "person" : "people"}` : null,
    shared.length
      ? `${mutual > 0 ? "they also build" : "also builds"} with ${listWords(shared.slice(0, 3).map((s) => s.name))}`
      : null,
    !mutual && brings && shared.length ? `works in ${brings}` : null,
  ];
  return { score, reason: sentence(parts.filter(Boolean).join(", and ")) };
}

export function rank<T>(
  items: T[],
  score: (item: T) => Match | null,
  take: number,
): (T & { match: Match })[] {
  return items
    .flatMap((item) => {
      const match = score(item);
      return match ? [{ ...item, match }] : [];
    })
    .sort((a, b) => b.match.score - a.match.score)
    .slice(0, take);
}
