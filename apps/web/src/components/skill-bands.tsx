import type { SkillBand } from "@devconnect/db";

export interface SkillBandItem {
  name: string;
  band: SkillBand;
  evidence: { name: string | null; private: boolean; commits: number }[];
}

const LABEL: Record<SkillBand, string> = {
  DEEP: "Deep",
  STRONG: "Strong",
  WORKING: "Working",
  LEARNING: "Learning",
};

/** Band thickness is how much real work backs the skill. */
const THICKNESS: Record<SkillBand, string> = {
  DEEP: "h-3.5",
  STRONG: "h-2.5",
  WORKING: "h-1.5",
  LEARNING: "h-2.5",
};

function evidenceText(evidence: SkillBandItem["evidence"]): string {
  const commits = evidence.reduce((n, e) => n + e.commits, 0);
  const names = evidence.map((e) => (e.private ? "a private repo" : e.name));
  const list =
    names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
  return `${commits.toLocaleString("en")} commit${commits === 1 ? "" : "s"} in ${list}`;
}

/**
 * Skills drawn as evidence bands. Learning is an open seat (dashed), not a weakness.
 */
export function SkillBands({ skills }: { skills: SkillBandItem[] }) {
  return (
    <ul className="flex flex-col gap-5">
      {skills.map((s) => (
        <li
          key={s.name}
          className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-x-4 gap-y-1"
        >
          <span className="truncate font-semibold">{s.name}</span>
          <span className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={`${THICKNESS[s.band]} flex-1 rounded-full ${
                s.band === "LEARNING"
                  ? "border-seat bg-seat-soft border-2 border-dashed"
                  : s.band === "WORKING"
                    ? "bg-ink-quiet"
                    : "bg-primary"
              }`}
            />
            <span className="text-ink-quiet w-16 text-right text-sm">{LABEL[s.band]}</span>
          </span>
          <span className="text-ink-quiet col-start-2 text-sm leading-relaxed">
            {evidenceText(s.evidence)}
          </span>
        </li>
      ))}
    </ul>
  );
}
