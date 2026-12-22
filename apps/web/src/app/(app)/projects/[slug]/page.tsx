import { getDb } from "@devconnect/db";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton, ActionForm, Submit, TextArea } from "@/components/action-form";
import { projectFacts } from "@/components/project-list";
import { Prose } from "@/components/prose";
import { ReportButton } from "@/components/report-button";
import { SeatRing, SeatsRow, seatCount } from "@/components/seats";
import { button, card, chip, heading } from "@/components/ui";
import { getProjectFor } from "@/server/projects/queries";
import { requireProfile } from "@/server/session";
import { askToJoin, decideRequest, withdrawRequest } from "../actions";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const { profile } = await requireProfile();
  const { project, mine, lead } = await getProjectFor(profile, (await params).slug);
  const pending = mine
    ? null
    : await getDb().seatRequest.findFirst({
        where: { projectId: project.id, profileId: profile.id, status: "PENDING" },
        include: { seat: true, sender: { select: { displayName: true, handle: true } } },
      });
  const seats = { members: project.members, open: project.seats };
  const paidForTeen = profile.ageBand === "TEEN" && project.compensation === "PAID";
  const taking = project.status === "ACTIVE" && !project.hiddenAt;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <article className="flex min-w-0 flex-col gap-8">
        {project.hiddenAt && (
          <p
            role="status"
            className="bg-danger-soft text-danger rounded-control p-4 text-sm font-medium"
          >
            Moderators have hidden this project. Only the team can see it.
          </p>
        )}
        <header className="flex flex-col gap-3">
          <h1 className="font-display text-display font-extrabold text-balance break-words">
            {project.title}
          </h1>
          <p className="text-ink-quiet max-w-prose text-lg leading-relaxed">{project.pitch}</p>
          {project.status !== "ACTIVE" && (
            <p className="bg-joined-soft text-on-joined-soft rounded-chip self-start px-3 py-1 text-sm font-semibold">
              {project.status === "SHIPPED" ? "Shipped" : "Archived"}
            </p>
          )}
        </header>
        <section className={`${card} flex flex-col gap-6`} aria-labelledby="seats">
          <h2 id="seats" className={heading}>
            {seatCount(seats)}
          </h2>
          <SeatsRow {...seats} />
        </section>
        <section className="flex flex-col gap-3" aria-labelledby="about">
          <h2 id="about" className={heading}>
            What we&apos;re building
          </h2>
          <Prose text={project.description} />
        </section>
      </article>

      <aside className="flex flex-col gap-6">
        {mine && (
          <div className="flex flex-col gap-3">
            <Link href={`/projects/${project.slug}/team`} className={button.primary}>
              Open team space
            </Link>
            {lead && (
              <Link href={`/projects/${project.slug}/edit`} className={button.secondary}>
                Edit project
              </Link>
            )}
          </div>
        )}

        {pending?.kind === "INVITE" && (
          <section className={`${card} flex flex-col gap-4`}>
            <p>
              <span className="font-semibold">{pending.sender.displayName}</span> invited you to the{" "}
              <span className="font-semibold">{pending.seat.role}</span> seat.
            </p>
            {pending.message && <p className="text-ink-quiet leading-relaxed">{pending.message}</p>}
            <div className="flex flex-wrap gap-2">
              <ActionButton
                action={decideRequest}
                hidden={{ requestId: pending.id, accept: "yes" }}
                tone="smallSeat"
              >
                Take the seat
              </ActionButton>
              <ActionButton
                action={decideRequest}
                hidden={{ requestId: pending.id, accept: "no" }}
                tone="smallSecondary"
              >
                Decline
              </ActionButton>
            </div>
          </section>
        )}
        {pending?.kind === "APPLICATION" && (
          <section className={`${card} flex flex-col gap-4`}>
            <p>
              You asked for the <span className="font-semibold">{pending.seat.role}</span> seat. The
              team will answer here.
            </p>
            <ActionButton
              action={withdrawRequest}
              hidden={{ requestId: pending.id }}
              tone="smallSecondary"
            >
              Withdraw request
            </ActionButton>
          </section>
        )}

        {!mine && !pending && taking && project.seats.length > 0 && (
          <section className={`${card} flex flex-col gap-2`} aria-labelledby="open-seats">
            <h2 id="open-seats" className={heading}>
              Open seats
            </h2>
            {paidForTeen ? (
              <p className="text-ink-quiet text-sm leading-relaxed">
                Paid seats are for people 18 and older.
              </p>
            ) : (
              <ul className="divide-line divide-y">
                {project.seats.map((s) => (
                  <li key={s.id} className="py-4">
                    <details className="group">
                      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3">
                        <SeatRing size="sm" />
                        <span className="flex-1 leading-tight">
                          <span className="font-semibold">{s.role}</span>
                          {s.detail && (
                            <span className="text-ink-quiet block text-sm">{s.detail}</span>
                          )}
                        </span>
                        <span className="text-sm font-semibold underline underline-offset-4 group-open:hidden">
                          Ask to join
                        </span>
                      </summary>
                      <ActionForm
                        action={askToJoin}
                        hidden={{ seatId: s.id }}
                        className="flex flex-col gap-3 pt-4"
                      >
                        <TextArea
                          name="message"
                          label="Message to the team (optional)"
                          hint="What would you do first?"
                          rows={3}
                          maxLength={600}
                        />
                        <Submit tone="seat">Ask to join</Submit>
                      </ActionForm>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="flex flex-col gap-3">
          <ul className="flex flex-wrap gap-2" aria-label="Details">
            {projectFacts(project).map((f) => (
              <li key={f} className={`${chip} bg-surface`}>
                {f}
              </li>
            ))}
          </ul>
          {project.stack.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Tools and technologies">
              {project.stack.map((s) => (
                <li key={s} className={`${chip} bg-surface text-ink-quiet`}>
                  {s}
                </li>
              ))}
            </ul>
          )}
          {project.repoUrl && (
            <a
              href={project.repoUrl}
              rel="noopener noreferrer nofollow"
              className="font-semibold break-all underline underline-offset-4"
            >
              {project.repoUrl.replace("https://", "")}
            </a>
          )}
          {!mine && <ReportButton type="PROJECT" id={project.id} />}
        </section>
      </aside>
    </div>
  );
}
