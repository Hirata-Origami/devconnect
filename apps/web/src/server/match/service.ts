import "server-only";
import { getDb, type Prisma, type Profile } from "@devconnect/db";
import { connectionIds } from "../feed/service";
import { blockedIds } from "../people/relations";
import { projectCard, visibleProjects, type ProjectCardData } from "../projects/queries";
import { matchPeer, matchPerson, matchProject, rank, type Person } from "./rank";

/** Candidates scored per request. Enough to find good ones, small enough to stay quick. */
const POOL = 200;

const personSelect = {
  id: true,
  handle: true,
  displayName: true,
  headline: true,
  avatarUrl: true,
  roles: true,
  tags: true,
  availability: true,
  timezone: true,
  hoursPerWeek: true,
  followOnly: true,
  skills: { select: { name: true, band: true }, orderBy: { score: "desc" }, take: 20 },
} satisfies Prisma.ProfileSelect;
export type Suggested = Prisma.ProfileGetPayload<{ select: typeof personSelect }>;

async function asPerson(me: Profile): Promise<Person> {
  const skills = await getDb().skill.findMany({
    where: { profileId: me.id },
    select: { name: true, band: true },
    orderBy: { score: "desc" },
    take: 20,
  });
  return { ...me, skills };
}

/**
 * Who may be suggested to this person: same age group, in good standing, no blocks.
 * Mixed ages are never suggested, in either direction.
 */
export async function discoverable(me: Profile): Promise<Prisma.ProfileWhereInput> {
  return {
    ageBand: me.ageBand,
    accountStatus: "ACTIVE",
    id: { notIn: [me.id, ...(await blockedIds(me.id))] },
  };
}

/** People who share at least one of these skills, tools or roles. */
function touching(terms: string[], roles: string[]): Prisma.ProfileWhereInput {
  const lower = [...new Set(terms.map((t) => t.toLowerCase()))].slice(0, 30);
  return {
    OR: [
      { tags: { hasSome: lower } },
      { roles: { hasSome: roles } },
      ...lower.map((name) => ({
        skills: { some: { name: { equals: name, mode: "insensitive" as const } } },
      })),
    ],
  };
}

export async function suggestProjects(
  me: Profile,
  take = 4,
): Promise<{ project: ProjectCardData; reason: string }[]> {
  const db = getDb();
  const [person, visible] = await Promise.all([asPerson(me), visibleProjects(me)]);
  const projects = await db.project.findMany({
    where: {
      AND: [
        visible,
        {
          status: "ACTIVE",
          seats: { some: { memberId: null } },
          members: { none: { profileId: me.id } },
          requests: { none: { profileId: me.id } },
        },
      ],
    },
    include: projectCard,
    orderBy: { createdAt: "desc" },
    take: POOL,
  });
  return rank(
    projects.map((project) => ({ project })),
    ({ project }) => matchProject(person, project),
    take,
  ).map(({ project, match }) => ({ project, reason: match.reason }));
}

export async function suggestPeopleForProject(me: Profile, project: ProjectCardData, take = 6) {
  if (project.seats.length === 0) return [];
  const terms = [...project.stack, ...project.seats.flatMap((s) => s.skills)];
  const people = await getDb().profile.findMany({
    where: {
      AND: [
        await discoverable(me),
        touching(
          terms,
          project.seats.map((s) => s.role),
        ),
        {
          availability: { not: "BUSY" },
          memberships: { none: { projectId: project.id } },
          seatRequests: { none: { projectId: project.id } },
        },
      ],
    },
    select: personSelect,
    orderBy: { updatedAt: "desc" },
    take: POOL,
  });
  return rank(people, (p) => matchPerson(p, project), take).map(({ match, ...person }) => {
    const { role } = matchPerson(person, project)!;
    return { person, reason: match.reason, seat: project.seats.find((s) => s.role === role)! };
  });
}

export async function suggestPeople(me: Profile, take = 6) {
  const db = getDb();
  const [person, mine] = await Promise.all([asPerson(me), connectionIds(me.id)]);
  const candidates = await db.profile.findMany({
    where: {
      AND: [
        await discoverable(me),
        {
          connectionsLow: { none: { highId: me.id } },
          connectionsHigh: { none: { lowId: me.id } },
          followers: { none: { followerId: me.id } },
        },
        {
          OR: [
            touching([...person.skills.map((s) => s.name), ...me.tags], me.roles),
            { connectionsLow: { some: { highId: { in: mine }, status: "ACCEPTED" } } },
            { connectionsHigh: { some: { lowId: { in: mine }, status: "ACCEPTED" } } },
          ],
        },
      ],
    },
    select: personSelect,
    orderBy: { updatedAt: "desc" },
    take: POOL,
  });
  const ids = candidates.map((c) => c.id);
  const links = mine.length
    ? await db.connection.findMany({
        where: {
          status: "ACCEPTED",
          OR: [
            { lowId: { in: ids }, highId: { in: mine } },
            { highId: { in: ids }, lowId: { in: mine } },
          ],
        },
        select: { lowId: true, highId: true },
      })
    : [];
  const mutual = new Map<string, number>();
  const candidateIds = new Set(ids);
  for (const l of links) {
    for (const id of [l.lowId, l.highId])
      if (candidateIds.has(id)) mutual.set(id, (mutual.get(id) ?? 0) + 1);
  }
  return rank(candidates, (c) => matchPeer(person, c, mutual.get(c.id) ?? 0), take).map(
    ({ match, ...p }) => ({
      person: p,
      reason: match.reason,
    }),
  );
}

export const PEOPLE_PER_PAGE = 20;

export async function searchPeople(
  me: Profile,
  f: { q?: string; role?: string; looking: boolean; page: number },
) {
  const mine = await connectionIds(me.id);
  const has = (v: string) => ({ contains: v, mode: "insensitive" as const });
  const rows = await getDb().profile.findMany({
    where: {
      AND: [
        { accountStatus: "ACTIVE", id: { notIn: [me.id, ...(await blockedIds(me.id))] } },
        // Mixed ages only find each other once connected.
        { OR: [{ ageBand: me.ageBand }, { id: { in: mine } }] },
        f.q
          ? {
              OR: [
                { displayName: has(f.q) },
                { handle: has(f.q) },
                { headline: has(f.q) },
                { tags: { has: f.q.toLowerCase() } },
                { skills: { some: { name: { equals: f.q, mode: "insensitive" } } } },
              ],
            }
          : {},
        f.role ? { roles: { has: f.role.toLowerCase() } } : {},
        f.looking ? { availability: "LOOKING" } : {},
      ],
    },
    select: personSelect,
    orderBy: [{ availability: "asc" }, { updatedAt: "desc" }],
    skip: (f.page - 1) * PEOPLE_PER_PAGE,
    take: PEOPLE_PER_PAGE + 1,
  });
  return { people: rows.slice(0, PEOPLE_PER_PAGE), hasMore: rows.length > PEOPLE_PER_PAGE };
}
