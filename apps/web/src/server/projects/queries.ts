import "server-only";
import {
  getDb,
  type Compensation,
  type Prisma,
  type Profile,
  type ProjectStage,
  type WorkMode,
} from "@devconnect/db";
import { notFound } from "next/navigation";
import { blockedIds, connectionIds, relationBetween, relationsWith } from "../people/relations";
import { isStaff } from "../session";

const person = { select: { id: true, handle: true, displayName: true, avatarUrl: true } } as const;

/** Everything a listing or a seats row needs. */
export const projectCard = {
  members: {
    where: { leftAt: null },
    orderBy: { joinedAt: "asc" },
    select: { id: true, title: true, profileId: true, role: true, profile: person },
  },
  seats: {
    where: { memberId: null },
    orderBy: { position: "asc" },
    select: { id: true, role: true, skills: true, detail: true },
  },
} satisfies Prisma.ProjectInclude;

export type ProjectCardData = Prisma.ProjectGetPayload<{ include: typeof projectCard }>;

/** Projects this person may see in lists. */
export async function visibleProjects(me: Profile): Promise<Prisma.ProjectWhereInput> {
  const [blocked, connected] = await Promise.all([blockedIds(me.id), connectionIds(me.id)]);
  return {
    hiddenAt: null,
    owner: { accountStatus: { not: "BANNED" } },
    ownerId: { notIn: blocked },
    // Adults don't come across projects led by teens they aren't connected with.
    ...(me.ageBand === "ADULT"
      ? {
          OR: [
            { owner: { ageBand: "ADULT" as const } },
            { ownerId: { in: [...connected, me.id] } },
          ],
        }
      : {}),
    ...(me.ageBand === "TEEN" ? { compensation: { not: "PAID" as const } } : {}),
  };
}

export interface ProjectFilters {
  q?: string;
  role?: string;
  stage?: ProjectStage;
  pay?: Compensation;
  mode?: WorkMode;
  page: number;
}

export const PROJECTS_PER_PAGE = 15;

export async function searchProjects(me: Profile, f: ProjectFilters) {
  const text = f.q ? { contains: f.q, mode: "insensitive" as const } : undefined;
  const rows = await getDb().project.findMany({
    where: {
      AND: [
        await visibleProjects(me),
        {
          status: "ACTIVE",
          stage: f.stage,
          workMode: f.mode,
          compensation: f.pay,
          seats: f.role
            ? { some: { memberId: null, role: { contains: f.role, mode: "insensitive" } } }
            : undefined,
        },
        text
          ? {
              OR: [
                { title: text },
                { pitch: text },
                { stack: { has: f.q!.toLowerCase() } },
                { seats: { some: { skills: { has: f.q!.toLowerCase() } } } },
              ],
            }
          : {},
      ],
    },
    include: projectCard,
    orderBy: { createdAt: "desc" },
    skip: (f.page - 1) * PROJECTS_PER_PAGE,
    take: PROJECTS_PER_PAGE + 1,
  });
  return { projects: rows.slice(0, PROJECTS_PER_PAGE), hasMore: rows.length > PROJECTS_PER_PAGE };
}

/** One project as this person may see it, with their standing on it. 404 if they may not. */
export async function getProjectFor(me: Profile, slug: string) {
  const project = await getDb().project.findUnique({
    where: { slug },
    include: { ...projectCard, owner: true, conversation: { select: { id: true } } },
  });
  if (!project) notFound();
  const mine = project.members.find((m) => m.profileId === me.id) ?? null;
  const rel = await relationBetween(me.id, project.ownerId);
  if (!mine && !isStaff(me)) {
    if (project.hiddenAt || project.owner.accountStatus === "BANNED") notFound();
    if (rel.blocked) notFound();
    if (me.ageBand === "ADULT" && project.owner.ageBand === "TEEN" && !rel.connected) {
      // Same rule as the lists, unless someone on the team invited them.
      const invited = await getDb().seatRequest.count({
        where: { projectId: project.id, profileId: me.id, kind: "INVITE", status: "PENDING" },
      });
      if (!invited) notFound();
    }
  }
  const lead = mine?.role === "OWNER" || mine?.role === "MAINTAINER";
  return { project, mine, lead };
}

/**
 * Requests waiting on a team, as this lead may see them. Checked on every read, because
 * roles, blocks and connections change after a request was sent.
 */
export async function pendingRequests(me: Profile, projectId: string) {
  const rows = await getDb().seatRequest.findMany({
    where: { projectId, status: "PENDING" },
    orderBy: { createdAt: "asc" },
    include: {
      seat: true,
      profile: {
        select: {
          ...person.select,
          ageBand: true,
          skills: { orderBy: { score: "desc" }, take: 5, select: { name: true } },
        },
      },
    },
  });
  const relation = await relationsWith(
    me.id,
    rows.map((r) => r.profileId),
  );
  return rows
    .filter((r) => !relation(r.profileId).blocked)
    .map((r) => {
      // An adult's note never reaches a teen they aren't connected with.
      const hideNote =
        r.kind === "APPLICATION" &&
        me.ageBand === "TEEN" &&
        r.profile.ageBand === "ADULT" &&
        !relation(r.profileId).connected;
      return { ...r, message: hideNote ? null : r.message };
    });
}
