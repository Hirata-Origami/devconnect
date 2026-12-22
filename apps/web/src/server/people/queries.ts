import "server-only";
import { getDb, type Profile } from "@devconnect/db";
import { notFound } from "next/navigation";
import { isStaff } from "../session";
import { projectCard, visibleProjects } from "../projects/queries";
import type { Relation } from "./policy";
import { pairKey, relationBetween } from "./relations";
import { reputationOf } from "./reputation";

const person = {
  select: {
    id: true,
    handle: true,
    displayName: true,
    avatarUrl: true,
    headline: true,
    roles: true,
  },
} as const;

/** Location and links of a teen are only for people their own age and those they chose. */
export function hidesDetails(
  viewer: Pick<Profile, "id" | "ageBand">,
  p: Pick<Profile, "id" | "ageBand">,
  rel: Relation,
) {
  return viewer.id !== p.id && viewer.ageBand === "ADULT" && p.ageBand === "TEEN" && !rel.connected;
}

/** A profile as this viewer may see it. 404 when it doesn't exist, is banned, or either blocked. */
export async function getProfileFor(me: Profile, handle: string) {
  const db = getDb();
  const profile = await db.profile.findUnique({
    where: { handle: handle.toLowerCase() },
    include: {
      skills: {
        where: { source: "github" },
        orderBy: { score: "desc" },
        select: { name: true, band: true, evidence: true },
      },
      github: { select: { login: true, installationId: true } },
    },
  });
  if (!profile || (profile.accountStatus === "BANNED" && !isStaff(me))) notFound();
  const own = profile.id === me.id;
  const [relation, block, connection, following, followers, projects, reputation] =
    await Promise.all([
      relationBetween(me.id, profile.id),
      db.block.findUnique({
        where: { blockerId_blockedId: { blockerId: me.id, blockedId: profile.id } },
      }),
      own
        ? null
        : db.connection.findUnique({ where: { lowId_highId: pairKey(me.id, profile.id) } }),
      db.profileFollow.findUnique({
        where: { followerId_followedId: { followerId: me.id, followedId: profile.id } },
      }),
      db.profileFollow.count({ where: { followedId: profile.id } }),
      db.project.findMany({
        where: {
          members: { some: { profileId: profile.id, leftAt: null } },
          ...(own || isStaff(me) ? {} : { AND: [await visibleProjects(me)] }),
          status: { not: "ARCHIVED" },
        },
        include: projectCard,
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      reputationOf(profile.id),
    ]);
  if (relation.blocked && !block && !isStaff(me)) notFound();
  return {
    profile,
    own,
    relation,
    iBlocked: !!block,
    pending:
      connection?.status === "PENDING"
        ? connection.requestedById === me.id
          ? "sent"
          : "received"
        : null,
    note: connection?.status === "PENDING" ? connection.note : null,
    following: !!following,
    followers,
    projects,
    reputation,
    limited: hidesDetails(me, profile, relation),
  } as const;
}

export async function getNetwork(me: Profile) {
  const db = getDb();
  const active = { accountStatus: { not: "BANNED" as const } };
  const [connections, following, pages] = await Promise.all([
    db.connection.findMany({
      where: {
        OR: [
          { lowId: me.id, high: active },
          { highId: me.id, low: active },
        ],
      },
      include: { low: person, high: person },
      orderBy: { createdAt: "desc" },
    }),
    db.profileFollow.findMany({
      where: { followerId: me.id, followed: active },
      include: { followed: person },
      orderBy: { createdAt: "desc" },
    }),
    db.pageFollow.findMany({
      where: { followerId: me.id, page: { hiddenAt: null } },
      include: { page: { select: { slug: true, name: true } } },
    }),
  ]);
  const rows = connections.map((c) => ({
    person: c.lowId === me.id ? c.high : c.low,
    note: c.note,
    accepted: c.status === "ACCEPTED",
    sent: c.requestedById === me.id,
  }));
  return {
    received: rows.filter((r) => !r.accepted && !r.sent),
    sent: rows.filter((r) => !r.accepted && r.sent),
    connected: rows.filter((r) => r.accepted),
    following: following.map((f) => f.followed),
    pages: pages.map((p) => p.page),
  };
}
