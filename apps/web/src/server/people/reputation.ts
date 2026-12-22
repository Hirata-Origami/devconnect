import "server-only";
import { getDb, type Profile } from "@devconnect/db";
import { ActionError } from "../errors";
import { screenText } from "../moderation/rules";
import { notify } from "../notify";
import { blockedIds, relationBetween } from "./relations";

const SEALED_DAYS = 14;

/**
 * A review shows once the other person has reviewed back, or after two weeks, so nobody
 * writes theirs in reaction to the one they got.
 */
export function isRevealed(createdAt: Date, answered: boolean, now: Date = new Date()): boolean {
  return answered || now.getTime() - createdAt.getTime() > SEALED_DAYS * 86_400_000;
}

export async function endorse(me: Profile, toId: string, skill: string, on: boolean) {
  const db = getDb();
  const key = { fromId: me.id, toId, skill: skill.trim().toLowerCase() };
  if (!on) {
    await db.endorsement.deleteMany({ where: key });
    return;
  }
  const rel = await relationBetween(me.id, toId);
  if (rel.blocked || !(rel.connected || rel.sharedTeam)) {
    throw new ActionError("You can vouch for people you're connected with or on a team with.");
  }
  const target = await db.profile.findUnique({
    where: { id: toId },
    select: { handle: true, tags: true, skills: { select: { name: true } } },
  });
  const has =
    target &&
    [...target.tags, ...target.skills.map((s) => s.name.toLowerCase())].includes(key.skill);
  if (!has) throw new ActionError("That skill isn't on their profile.");
  const { count } = await db.endorsement.createMany({ data: key, skipDuplicates: true });
  if (count > 0) {
    await notify({
      recipientId: toId,
      actorId: me.id,
      type: "skill.endorsed",
      text: `vouched for your ${skill}.`,
      href: `/u/${target.handle}`,
    });
  }
}

/** Two memberships that overlapped in time. */
export function overlapped(
  a: { joinedAt: Date; leftAt: Date | null },
  b: { joinedAt: Date; leftAt: Date | null },
): boolean {
  const end = (m: { leftAt: Date | null }) => m.leftAt?.getTime() ?? Infinity;
  return a.joinedAt.getTime() < end(b) && b.joinedAt.getTime() < end(a);
}

export async function reviewTeammate(
  me: Profile,
  input: { projectId: string; toId: string; wouldBuildAgain: boolean; body: string },
) {
  if (input.toId === me.id) throw new ActionError("You can't review yourself.");
  const db = getDb();
  const members = await db.projectMember.findMany({
    where: { projectId: input.projectId, profileId: { in: [me.id, input.toId] } },
    include: { project: { select: { title: true } } },
  });
  const mine = members.find((m) => m.profileId === me.id);
  const theirs = members.find((m) => m.profileId === input.toId);
  if (!mine || !theirs || !overlapped(mine, theirs)) {
    throw new ActionError("You can only review people you were on a team with.");
  }
  if ((await relationBetween(me.id, input.toId)).blocked)
    throw new ActionError("This person isn't available.");
  screenText(input.body);
  const { count } = await db.review.createMany({
    data: { ...input, fromId: me.id },
    skipDuplicates: true,
  });
  if (count === 0) throw new ActionError("You've already reviewed them for this project.");
  await notify({
    recipientId: input.toId,
    actorId: me.id,
    type: "review.received",
    text: `wrote about working with you on ${mine.project.title}. Write yours to read it now.`,
    href: "/reviews",
  });
}

/** What a profile shows about someone's record. Counts, not an invented score. */
export async function reputationOf(profileId: string) {
  const db = getDb();
  const [received, given, endorsements, shipped] = await Promise.all([
    db.review.findMany({
      where: { toId: profileId, hiddenAt: null, from: { accountStatus: { not: "BANNED" } } },
      orderBy: { createdAt: "desc" },
      include: {
        from: { select: { id: true, handle: true, displayName: true, avatarUrl: true } },
        project: { select: { title: true, slug: true } },
      },
    }),
    db.review.findMany({ where: { fromId: profileId }, select: { toId: true, projectId: true } }),
    db.endorsement.findMany({
      where: { toId: profileId, from: { accountStatus: { not: "BANNED" } } },
      select: { skill: true, fromId: true },
    }),
    db.projectMember.count({
      where: { profileId, project: { status: "SHIPPED", hiddenAt: null } },
    }),
  ]);
  const answered = new Set(given.map((g) => `${g.projectId}:${g.toId}`));
  const reviews = received.filter((r) =>
    isRevealed(r.createdAt, answered.has(`${r.projectId}:${r.fromId}`)),
  );
  const vouches = new Map<string, string[]>();
  for (const e of endorsements) vouches.set(e.skill, [...(vouches.get(e.skill) ?? []), e.fromId]);
  return { reviews, sealed: received.length - reviews.length, vouches, shipped };
}

/** Past and present teammates this person hasn't reviewed yet, and reviews waiting on theirs. */
export async function reviewsToWrite(me: Profile) {
  const db = getDb();
  const [blocked, mine, written, received] = await Promise.all([
    blockedIds(me.id),
    db.projectMember.findMany({
      where: { profileId: me.id },
      include: {
        project: {
          select: {
            id: true,
            title: true,
            members: {
              include: {
                profile: { select: { id: true, handle: true, displayName: true, avatarUrl: true } },
              },
            },
          },
        },
      },
    }),
    db.review.findMany({ where: { fromId: me.id }, select: { projectId: true, toId: true } }),
    db.review.findMany({ where: { toId: me.id }, select: { projectId: true, fromId: true } }),
  ]);
  const key = (projectId: string, other: string) => `${projectId}:${other}`;
  const done = new Set(written.map((w) => key(w.projectId, w.toId)));
  const waiting = new Set(received.map((r) => key(r.projectId, r.fromId)));
  return mine.flatMap((m) =>
    m.project.members
      .filter(
        (o) =>
          o.profileId !== me.id &&
          !blocked.includes(o.profileId) &&
          overlapped(m, o) &&
          !done.has(key(m.projectId, o.profileId)),
      )
      .map((o) => ({
        project: { id: m.project.id, title: m.project.title },
        person: o.profile,
        title: o.title,
        waiting: waiting.has(key(m.projectId, o.profileId)),
      })),
  );
}
