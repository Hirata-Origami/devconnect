import { getDb } from "@devconnect/db";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton, ActionForm, Submit, TextField } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { SeatRing } from "@/components/seats";
import { button, card, heading, title } from "@/components/ui";
import { TASK_STATUS } from "@/server/projects/labels";
import { getProjectFor } from "@/server/projects/queries";
import { requireProfile } from "@/server/session";
import {
  addSeat,
  createTask,
  decideRequest,
  endMembership,
  inviteToSeat,
  removeSeat,
  setMemberRole,
  setProjectStatus,
  withdrawRequest,
} from "../../actions";
import { TaskCard } from "./task-card";
import { suggestPeopleForProject } from "@/server/match/service";
import { PersonRow } from "@/components/person-row";

export const metadata: Metadata = { title: "Team space" };

export default async function TeamPage({ params }: PageProps<"/projects/[slug]/team">) {
  const { profile } = await requireProfile();
  const { project, mine, lead } = await getProjectFor(profile, (await params).slug);
  if (!mine) notFound();
  const db = getDb();
  const [tasks, suggestions, requests] = await Promise.all([
    db.task.findMany({
      where: { projectId: project.id },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }),
    lead && project.status === "ACTIVE" && !project.hiddenAt
      ? suggestPeopleForProject(profile, project)
      : [],
    lead
      ? db.seatRequest.findMany({
          where: { projectId: project.id, status: "PENDING" },
          orderBy: { createdAt: "asc" },
          include: {
            seat: true,
            profile: {
              select: {
                id: true,
                handle: true,
                displayName: true,
                avatarUrl: true,
                headline: true,
                skills: { orderBy: { score: "desc" }, take: 5, select: { name: true } },
              },
            },
          },
        })
      : [],
  ]);
  const members = project.members.map((m) => ({ id: m.profileId, name: m.profile.displayName }));
  const owner = mine.role === "OWNER";

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href={`/projects/${project.slug}`}
            className="text-ink-quiet text-sm font-semibold hover:underline"
          >
            {project.title}
          </Link>
          <h1 className={title}>Team space</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {project.repoUrl && (
            <a
              href={project.repoUrl}
              rel="noopener noreferrer nofollow"
              className={button.secondary}
            >
              Repository
            </a>
          )}
          {project.conversation && (
            <Link href={`/messages/${project.conversation.id}`} className={button.primary}>
              Team chat
            </Link>
          )}
        </div>
      </header>

      {requests.length > 0 && (
        <section className={`${card} flex flex-col gap-4`} aria-labelledby="requests">
          <h2 id="requests" className={heading}>
            Waiting for an answer
          </h2>
          <ul className="divide-line divide-y">
            {requests.map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start"
              >
                <Avatar person={r.profile} />
                <div className="min-w-0 flex-1">
                  <p>
                    <Link href={`/u/${r.profile.handle}`} className="font-semibold hover:underline">
                      {r.profile.displayName}
                    </Link>{" "}
                    {r.kind === "APPLICATION" ? "asked for the" : "was invited to the"}{" "}
                    {r.seat.role} seat
                  </p>
                  {r.profile.skills.length > 0 && (
                    <p className="text-ink-quiet text-sm">
                      GitHub shows {r.profile.skills.map((s) => s.name).join(", ")}
                    </p>
                  )}
                  {r.message && <p className="mt-2 max-w-prose leading-relaxed">{r.message}</p>}
                </div>
                <div className="flex gap-2">
                  {r.kind === "APPLICATION" ? (
                    <>
                      <ActionButton
                        action={decideRequest}
                        hidden={{ requestId: r.id, accept: "yes" }}
                        tone="smallSeat"
                      >
                        Give the seat
                      </ActionButton>
                      <ActionButton
                        action={decideRequest}
                        hidden={{ requestId: r.id, accept: "no" }}
                        tone="smallSecondary"
                      >
                        Decline
                      </ActionButton>
                    </>
                  ) : (
                    r.senderId === profile.id && (
                      <ActionButton
                        action={withdrawRequest}
                        hidden={{ requestId: r.id }}
                        tone="smallSecondary"
                      >
                        Withdraw invite
                      </ActionButton>
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-4" aria-labelledby="board">
        <h2 id="board" className={heading}>
          Board
        </h2>
        <ActionForm
          action={createTask}
          hidden={{ projectId: project.id }}
          resetOnSuccess
          quiet
          className="flex flex-wrap items-start gap-3"
        >
          <div className="min-w-60 flex-1">
            <TextField
              name="title"
              label="New task"
              hideLabel
              placeholder="What needs doing?"
              maxLength={200}
            />
          </div>
          <Submit>Add task</Submit>
        </ActionForm>
        <div className="grid gap-5 md:grid-cols-3">
          {(["TODO", "DOING", "DONE"] as const).map((status) => {
            const list = tasks.filter((t) => t.status === status);
            return (
              <section
                key={status}
                aria-label={TASK_STATUS[status]}
                className="flex flex-col gap-3"
              >
                <h3 className="text-ink-quiet text-sm font-semibold">
                  {TASK_STATUS[status]} ({list.length})
                </h3>
                <ul className="flex flex-col gap-2">
                  {list.map((t) => (
                    <TaskCard
                      key={t.id}
                      task={{ id: t.id, title: t.title, status, assigneeId: t.assigneeId }}
                      members={members}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </section>

      <section className={`${card} flex flex-col gap-5`} aria-labelledby="team">
        <h2 id="team" className={heading}>
          Team
        </h2>
        <ul className="divide-line divide-y">
          {project.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
              <Avatar person={m.profile} size="sm" />
              <span className="min-w-40 flex-1">
                <Link href={`/u/${m.profile.handle}`} className="font-semibold hover:underline">
                  {m.profile.displayName}
                </Link>
                <span className="text-ink-quiet block text-sm">
                  {m.title}
                  {m.role === "OWNER" ? ", owner" : m.role === "MAINTAINER" ? ", maintainer" : ""}
                </span>
              </span>
              {owner && m.role !== "OWNER" && (
                <ActionButton
                  action={setMemberRole}
                  hidden={{
                    projectId: project.id,
                    profileId: m.profileId,
                    role: m.role === "MEMBER" ? "MAINTAINER" : "MEMBER",
                  }}
                  tone="quiet"
                >
                  {m.role === "MEMBER" ? "Make maintainer" : "Make member"}
                </ActionButton>
              )}
              {m.role !== "OWNER" && (lead || m.profileId === profile.id) && (
                <ActionButton
                  action={endMembership}
                  hidden={{ projectId: project.id, profileId: m.profileId }}
                  tone="quiet"
                  confirm={
                    m.profileId === profile.id
                      ? `Leave ${project.title}? You'll lose access to this space.`
                      : `Remove ${m.profile.displayName} from the team?`
                  }
                >
                  {m.profileId === profile.id ? "Leave team" : "Remove"}
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
        <ul className="flex flex-col gap-4">
          {project.seats.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3">
              <SeatRing size="sm" />
              <span className="min-w-40 flex-1">
                <span className="font-semibold">{s.role}</span>
                <span className="text-ink-quiet block text-sm">
                  {s.skills.join(", ") || "open seat"}
                </span>
              </span>
              {lead && (
                <>
                  <ActionForm
                    action={inviteToSeat}
                    hidden={{ seatId: s.id }}
                    resetOnSuccess
                    className="flex flex-wrap items-center gap-2"
                  >
                    <div className="w-44">
                      <TextField
                        name="handle"
                        label={`Handle to invite as ${s.role}`}
                        hideLabel
                        placeholder="@handle"
                      />
                    </div>
                    <Submit tone="smallSeat">Invite</Submit>
                  </ActionForm>
                  <ActionButton action={removeSeat} hidden={{ seatId: s.id }} tone="quiet">
                    Remove seat
                  </ActionButton>
                </>
              )}
            </li>
          ))}
        </ul>
        {lead && (
          <details>
            <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
              Open another seat
            </summary>
            <ActionForm
              action={addSeat}
              hidden={{ projectId: project.id }}
              resetOnSuccess
              className="grid gap-4 pt-3 sm:grid-cols-2"
            >
              <TextField name="role" label="Role" maxLength={40} />
              <TextField name="skills" label="Skills (commas)" />
              <TextField name="detail" label="What they'd do (optional)" maxLength={140} />
              <Submit className="self-end">Open seat</Submit>
            </ActionForm>
          </details>
        )}
      </section>

      {suggestions.length > 0 && (
        <section className={`${card} flex flex-col gap-4`} aria-labelledby="fits">
          <h2 id="fits" className={heading}>
            People who fit your open seats
          </h2>
          <ul className="divide-line divide-y">
            {suggestions.map(({ person, reason, seat }) => (
              <PersonRow key={person.id} person={person} reason={reason}>
                <ActionButton
                  action={inviteToSeat}
                  hidden={{ seatId: seat.id, handle: person.handle }}
                  tone="smallSeat"
                >
                  Invite as {seat.role}
                </ActionButton>
              </PersonRow>
            ))}
          </ul>
        </section>
      )}

      {project.members.length > 1 && (
        <p>
          <Link href="/reviews" className="font-semibold underline underline-offset-4">
            Review your teammates
          </Link>
        </p>
      )}

      {owner && (
        <section className="flex flex-wrap gap-3" aria-label="Project status">
          {project.status === "ACTIVE" ? (
            <>
              <ActionButton
                action={setProjectStatus}
                hidden={{ projectId: project.id, status: "SHIPPED" }}
              >
                Mark as shipped
              </ActionButton>
              <ActionButton
                action={setProjectStatus}
                hidden={{ projectId: project.id, status: "ARCHIVED" }}
                confirm="Archive this project? It leaves the project list and stops taking people. You can reopen it."
              >
                Archive
              </ActionButton>
            </>
          ) : (
            <ActionButton
              action={setProjectStatus}
              hidden={{ projectId: project.id, status: "ACTIVE" }}
            >
              Reopen project
            </ActionButton>
          )}
        </section>
      )}
    </div>
  );
}
