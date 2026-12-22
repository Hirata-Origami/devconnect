import Link from "next/link";
import { COMPENSATION, STAGE, WORK_MODE } from "@/server/projects/labels";
import type { ProjectCardData } from "@/server/projects/queries";
import { Avatar } from "./avatar";
import { SeatRing } from "./seats";
import { chip } from "./ui";

export function projectFacts(p: {
  stage: keyof typeof STAGE;
  compensation: keyof typeof COMPENSATION;
  workMode: keyof typeof WORK_MODE;
  location: string | null;
  hoursPerWeek: number | null;
}): string[] {
  return [
    STAGE[p.stage],
    COMPENSATION[p.compensation],
    p.location ? `${WORK_MODE[p.workMode]}, ${p.location}` : WORK_MODE[p.workMode],
    ...(p.hoursPerWeek ? [`${p.hoursPerWeek} hours a week`] : []),
  ];
}

/** Projects as rows separated by a line, each led by its seats. `reasons` say why it's shown. */
export function ProjectList({
  projects,
  reasons,
}: {
  projects: ProjectCardData[];
  reasons?: Map<string, string>;
}) {
  return (
    <ul className="divide-line divide-y">
      {projects.map((p) => {
        const reason = reasons?.get(p.id);
        return (
          <li key={p.id} className="flex flex-col gap-3 py-6 first:pt-0 last:pb-0">
            <div className="flex flex-col gap-1">
              <h3 className="text-heading font-semibold">
                <Link href={`/projects/${p.slug}`} className="hover:underline">
                  {p.title}
                </Link>
              </h3>
              <p className="max-w-prose leading-relaxed">{p.pitch}</p>
              {reason && <p className="text-ink-quiet italic">{reason}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex -space-x-2">
                {p.members.slice(0, 5).map((m) => (
                  <Avatar key={m.id} person={m.profile} size="sm" />
                ))}
                {p.seats.slice(0, 4).map((s) => (
                  <SeatRing key={s.id} size="sm" />
                ))}
              </span>
              <span className="text-sm">
                {p.seats.length > 0 ? (
                  <>
                    <span className="font-semibold">Open: </span>
                    {p.seats.map((s) => s.role).join(", ")}
                  </>
                ) : (
                  "Every seat is filled"
                )}
              </span>
            </div>
            <ul className="flex flex-wrap gap-2" aria-label="Details">
              {projectFacts(p).map((f) => (
                <li key={f} className={chip}>
                  {f}
                </li>
              ))}
              {p.stack.slice(0, 5).map((s) => (
                <li key={s} className={`${chip} text-ink-quiet`}>
                  {s}
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
