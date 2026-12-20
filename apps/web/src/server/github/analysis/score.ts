import { catalogDependency, catalogLanguage, type CatalogKind } from "./catalog";

/** What we know about one repository, collected from the GitHub API. */
export interface RepoFacts {
  id: string;
  fullName: string;
  private: boolean;
  fork: boolean;
  /** Bytes per language. */
  languages: Record<string, number>;
  pushedAt: string | null;
  userCommits: number;
  totalCommits: number;
  dependencies: string[];
}

export type Band = "LEARNING" | "WORKING" | "STRONG" | "DEEP";

export interface EvidenceItem {
  repoId: string;
  /** Null for private repositories: their names are never shown. */
  name: string | null;
  private: boolean;
  commits: number;
}

export interface ScoredSkill {
  name: string;
  kind: CatalogKind;
  band: Band;
  score: number;
  evidence: EvidenceItem[];
}

const MIN_LANGUAGE_SHARE = 0.05;
// Below 1 so a framework never outranks the language most of its repos are written in.
const FRAMEWORK_FACTOR = 0.6;
const RECENCY_HALF_LIFE_YEARS = 1.5;
const MIN_RECENCY = 0.15;
const MIN_SCORE = 0.3;
const MAX_SKILLS = 40;
const MAX_EVIDENCE = 3;

/**
 * How much one repo says about the person: their share of the commits, how many
 * they made (diminishing), and how recently the repo was active.
 */
export function repoWeight(repo: RepoFacts, now: Date): number {
  if (repo.userCommits <= 0) return 0;
  const ownership =
    repo.totalCommits > 0 ? Math.max(repo.userCommits / repo.totalCommits, 0.05) : 1;
  const activity = Math.log2(1 + repo.userCommits);
  const ageYears = repo.pushedAt
    ? Math.max(0, (now.getTime() - new Date(repo.pushedAt).getTime()) / (365.25 * 86_400_000))
    : 5;
  const recency = Math.max(MIN_RECENCY, 0.5 ** (ageYears / RECENCY_HALF_LIFE_YEARS));
  return Math.min(ownership, 1) * activity * recency;
}

/**
 * Bands need breadth as well as depth: one huge repo can make a skill STRONG at most.
 */
export function bandFor(score: number, repoCount: number): Band {
  if (score >= 10 && repoCount >= 3) return "DEEP";
  if (score >= 4 && repoCount >= 2) return "STRONG";
  if (score >= 1.5) return "WORKING";
  return "LEARNING";
}

export function scoreSkills(repos: RepoFacts[], now: Date = new Date()): ScoredSkill[] {
  const acc = new Map<
    string,
    { kind: CatalogKind; score: number; parts: { repo: RepoFacts; value: number }[] }
  >();

  const add = (name: string, kind: CatalogKind, repo: RepoFacts, value: number) => {
    if (value <= 0) return;
    const entry = acc.get(name) ?? { kind, score: 0, parts: [] };
    entry.score += value;
    const existing = entry.parts.find((p) => p.repo.id === repo.id);
    if (existing) existing.value += value;
    else entry.parts.push({ repo, value });
    acc.set(name, entry);
  };

  for (const repo of repos) {
    const weight = repoWeight(repo, now);
    if (weight === 0) continue;

    const total = Object.values(repo.languages).reduce((a, b) => a + b, 0);
    if (total > 0) {
      for (const [language, bytes] of Object.entries(repo.languages)) {
        const share = bytes / total;
        if (share < MIN_LANGUAGE_SHARE) continue;
        const entry = catalogLanguage(language);
        if (entry) add(entry.name, entry.kind, repo, weight * share);
      }
    }

    // Several packages can map to one skill; count each skill once per repo.
    const seen = new Set<string>();
    for (const dep of repo.dependencies) {
      const entry = catalogDependency(dep);
      if (!entry || seen.has(entry.name)) continue;
      seen.add(entry.name);
      add(entry.name, entry.kind, repo, weight * FRAMEWORK_FACTOR);
    }
  }

  return [...acc.entries()]
    .map(([name, { kind, score, parts }]): ScoredSkill => {
      const top = parts.sort((a, b) => b.value - a.value);
      return {
        name,
        kind,
        score: Math.round(score * 100) / 100,
        band: bandFor(score, parts.length),
        evidence: top.slice(0, MAX_EVIDENCE).map(({ repo }) => ({
          repoId: repo.id,
          name: repo.private ? null : repo.fullName,
          private: repo.private,
          commits: repo.userCommits,
        })),
      };
    })
    .filter((s) => s.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SKILLS);
}
