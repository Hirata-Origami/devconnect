import "server-only";
import { randomBytes } from "node:crypto";
import { getDb, type MemberRole, type Prisma, type Profile, type TaskStatus } from "@devconnect/db";
import { notify, type Notice } from "../notify";
import { ActionError, assertAllowed, isUniqueViolation } from "../errors";
import { queueScreening } from "../feed/service";
import { screenText } from "../moderation/rules";
import { canApply, canInvite } from "../people/policy";
import { relationBetween, relationsWith } from "../people/relations";
import { slugify, type NewProjectInput, type ProjectInput, type SeatInput } from "./schema";

const TX = { timeout: 20_000 };
const pendingKey = (projectId: string, profileId: string) => `${projectId}:${profileId}`;
const isPaid = (p: { compensation: string }) => p.compensation === "PAID";

/** The actor's active membership, or an error. `lead` means owner or maintainer. */
export async function requireMember(
  projectId: string,
  me: Profile,
  need: "member" | "lead" | "owner",
) {
  const member = await getDb().projectMember.findUnique({
    where: { projectId_profileId: { projectId, profileId: me.id } },
    include: { project: true },
  });
  if (!member || member.leftAt) throw new ActionError("Only the team can do that.");
  const allowed: MemberRole[] =
    need === "owner"
      ? ["OWNER"]
      : need === "lead"
        ? ["OWNER", "MAINTAINER"]
        : ["OWNER", "MAINTAINER", "MEMBER"];
  if (!allowed.includes(member.role)) throw new ActionError("Only a project lead can do that.");
  return member;
}

async function leads(projectId: string): Promise<string[]> {
  const rows = await getDb().projectMember.findMany({
    where: { projectId, leftAt: null, role: { in: ["OWNER", "MAINTAINER"] } },
    select: { profileId: true },
  });
  return rows.map((r) => r.profileId);
}

export async function createProject(me: Profile, input: NewProjectInput) {
  const { seats, myRole, ...data } = input;
  if (me.ageBand === "TEEN" && isPaid(data)) {
    throw new ActionError("Paid projects are for people 18 and older.");
  }
  screenText(
    data.title,
    data.pitch,
    data.description,
    ...seats.map((s) => `${s.role} ${s.detail ?? ""}`),
  );
  const base = slugify(data.title);
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${randomBytes(3).toString("hex")}`;
    try {
      const project = await getDb().project.create({
        data: {
          ...data,
          slug,
          ownerId: me.id,
          members: { create: { profileId: me.id, role: "OWNER", title: myRole } },
          seats: { create: seats.map((s, position) => ({ ...s, position })) },
          conversation: {
            create: {
              kind: "PROJECT",
              title: data.title,
              members: { create: { profileId: me.id } },
            },
          },
        },
      });
      queueScreening("PROJECT", project.id, me);
      return project;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  throw new ActionError("That name is very popular. Try a slightly different one.");
}

export async function updateProject(me: Profile, projectId: string, input: ProjectInput) {
  await requireMember(projectId, me, "lead");
  screenText(input.title, input.pitch, input.description);
  if (isPaid(input)) {
    const teens = await getDb().projectMember.count({
      where: { projectId, leftAt: null, profile: { ageBand: "TEEN" } },
    });
    if (teens > 0)
      throw new ActionError(
        "Paid projects are for people 18 and older, and this team can't switch to paid.",
      );
  }
  const project = await getDb().project.update({
    where: { id: projectId },
    data: { ...input, conversation: { update: { title: input.title } } },
  });
  queueScreening("PROJECT", project.id, me);
  return project;
}

export async function setProjectStatus(
  me: Profile,
  projectId: string,
  status: "ACTIVE" | "SHIPPED" | "ARCHIVED",
) {
  await requireMember(projectId, me, "owner");
  const project = await getDb().project.update({
    where: { id: projectId },
    data: { status, ...(status === "SHIPPED" ? { shippedAt: new Date(), stage: "LAUNCHED" } : {}) },
    include: { members: { where: { leftAt: null }, select: { profileId: true } } },
  });
  if (status === "SHIPPED") {
    await notify(
      project.members.map((m) => ({
        recipientId: m.profileId,
        actorId: me.id,
        type: "project.shipped",
        text: `marked ${project.title} as shipped. Say how it was to work together.`,
        href: `/projects/${project.slug}/team`,
      })),
    );
  }
  return project;
}

export async function addSeat(me: Profile, projectId: string, seat: SeatInput) {
  await requireMember(projectId, me, "lead");
  screenText(seat.role, seat.detail);
  const open = await getDb().seat.count({ where: { projectId, memberId: null } });
  if (open >= 12) throw new ActionError("Twelve open seats is the limit.");
  await getDb().seat.create({ data: { ...seat, projectId, position: 100 + open } });
}

export async function removeSeat(me: Profile, seatId: string) {
  const seat = await getDb().seat.findUnique({ where: { id: seatId } });
  if (!seat) return;
  await requireMember(seat.projectId, me, "lead");
  const { count } = await getDb().seat.deleteMany({ where: { id: seatId, memberId: null } });
  if (count === 0)
    throw new ActionError("Someone is sitting there. Remove them from the team first.");
}

async function openSeat(seatId: string) {
  const seat = await getDb().seat.findUnique({
    where: { id: seatId },
    include: { project: { include: { owner: true } } },
  });
  if (!seat || seat.project.hiddenAt) throw new ActionError("That seat no longer exists.");
  if (seat.project.status !== "ACTIVE")
    throw new ActionError("This project isn't taking people right now.");
  if (seat.memberId) throw new ActionError("That seat was just filled.");
  return seat;
}

async function assertNotOnTeam(projectId: string, profileId: string, message: string) {
  const member = await getDb().projectMember.findUnique({
    where: { projectId_profileId: { projectId, profileId } },
  });
  if (member && !member.leftAt) throw new ActionError(message);
}

async function createRequest(data: Prisma.SeatRequestUncheckedCreateInput, duplicate: string) {
  try {
    return await getDb().seatRequest.create({
      data: { ...data, pendingKey: pendingKey(data.projectId, data.profileId) },
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ActionError(duplicate);
    throw error;
  }
}

export async function applyForSeat(me: Profile, seatId: string, message: string | null) {
  const seat = await openSeat(seatId);
  const { project } = seat;
  await assertNotOnTeam(project.id, me.id, "You're already on this team.");
  const rel = await relationBetween(me.id, project.ownerId);
  assertAllowed(canApply(me, project.owner, rel, { paid: isPaid(project) }));
  screenText(message);
  if (message && me.ageBand === "ADULT") {
    // Every lead reads the message, so it can't be a way to write to a teen they don't know.
    const teens = await getDb().projectMember.findMany({
      where: {
        projectId: project.id,
        leftAt: null,
        role: { not: "MEMBER" },
        profile: { ageBand: "TEEN" },
      },
      select: { profileId: true },
    });
    const relation = await relationsWith(
      me.id,
      teens.map((t) => t.profileId),
    );
    if (teens.some((t) => !relation(t.profileId).connected))
      throw new ActionError("This team doesn't take messages with requests. Ask without one.");
  }
  await createRequest(
    {
      kind: "APPLICATION",
      projectId: project.id,
      seatId,
      profileId: me.id,
      senderId: me.id,
      message,
    },
    "You already have an open request or invite for this project.",
  );
  await notify(
    (await leads(project.id)).map((recipientId) => ({
      recipientId,
      actorId: me.id,
      type: "seat.applied",
      text: `asked to join ${project.title} as ${seat.role}.`,
      href: `/projects/${project.slug}/team`,
    })),
  );
}

export async function inviteToSeat(
  me: Profile,
  seatId: string,
  handle: string,
  message: string | null,
) {
  const seat = await openSeat(seatId);
  const { project } = seat;
  await requireMember(project.id, me, "lead");
  const target = await getDb().profile.findUnique({
    where: { handle: handle.trim().toLowerCase().replace(/^@/, "") },
  });
  if (!target || target.accountStatus !== "ACTIVE")
    throw new ActionError("Nobody has that handle.");
  await assertNotOnTeam(project.id, target.id, "They're already on the team.");
  const rel = await relationBetween(me.id, target.id);
  assertAllowed(canInvite(me, target, rel, { paid: isPaid(project) }));
  screenText(message);
  await createRequest(
    {
      kind: "INVITE",
      projectId: project.id,
      seatId,
      profileId: target.id,
      senderId: me.id,
      message,
    },
    "There's already an open request or invite between you.",
  );
  await notify({
    recipientId: target.id,
    actorId: me.id,
    type: "seat.invited",
    text: `invited you to join ${project.title} as ${seat.role}.`,
    href: `/projects/${project.slug}`,
  });
}

/** Accept or decline. Leads decide on applications; the invited person decides on invites. */
export async function decideRequest(me: Profile, requestId: string, accept: boolean) {
  const db = getDb();
  const request = await db.seatRequest.findUnique({
    where: { id: requestId },
    include: {
      project: { include: { conversation: true } },
      seat: true,
      profile: true,
      sender: true,
    },
  });
  if (!request || request.status !== "PENDING")
    throw new ActionError("That request was already answered.");
  const { project, seat, profile } = request;
  if (request.kind === "INVITE") {
    if (profile.id !== me.id) throw new ActionError("Only the person invited can answer.");
    const inviter = await db.projectMember.findFirst({
      where: {
        projectId: project.id,
        profileId: request.senderId,
        leftAt: null,
        role: { not: "MEMBER" },
      },
    });
    if (accept && !inviter)
      throw new ActionError(
        "The person who invited you no longer runs this team. Ask to join instead.",
      );
  } else {
    await requireMember(project.id, me, "lead");
  }

  if (!accept) {
    await db.seatRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "DECLINED", pendingKey: null, decidedAt: new Date() },
    });
    if (request.kind === "APPLICATION") {
      await notify({
        recipientId: profile.id,
        actorId: null,
        type: "seat.declined",
        text: `${project.title} went another way for the ${seat.role} seat.`,
        href: `/projects`,
      });
    }
    return;
  }

  // Things may have changed since it was sent: blocks, bans, the project itself.
  if (project.status !== "ACTIVE" || project.hiddenAt)
    throw new ActionError("This project isn't taking people right now.");
  if (profile.accountStatus !== "ACTIVE") throw new ActionError("That account isn't active.");
  const rel = await relationBetween(
    request.kind === "INVITE" ? request.senderId : me.id,
    profile.id,
  );
  if (rel.blocked) throw new ActionError("This person isn't available.");
  if (profile.ageBand === "TEEN" && isPaid(project))
    throw new ActionError("Paid seats are for people 18 and older.");

  const others = await db.$transaction(async (tx) => {
    const claimed = await tx.seatRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "ACCEPTED", pendingKey: null, decidedAt: new Date() },
    });
    if (claimed.count === 0) throw new ActionError("That request was already answered.");
    const member = await tx.projectMember.upsert({
      where: { projectId_profileId: { projectId: project.id, profileId: profile.id } },
      create: { projectId: project.id, profileId: profile.id, title: seat.role },
      update: { leftAt: null, role: "MEMBER", title: seat.role, joinedAt: new Date() },
    });
    // Only an empty seat can be taken: a second accept finds none and rolls everything back.
    const taken = await tx.seat.updateMany({
      where: { id: seat.id, memberId: null },
      data: { memberId: member.id },
    });
    if (taken.count === 0) throw new ActionError("That seat was just filled.");
    if (project.conversation) {
      const key = { conversationId: project.conversation.id, profileId: profile.id };
      await tx.conversationMember.upsert({
        where: { conversationId_profileId: key },
        create: key,
        update: { leftAt: null },
      });
    }
    const waiting = await tx.seatRequest.findMany({
      where: { seatId: seat.id, status: "PENDING" },
    });
    await tx.seatRequest.updateMany({
      where: { id: { in: waiting.map((w) => w.id) } },
      data: { status: "DECLINED", pendingKey: null, decidedAt: new Date() },
    });
    return waiting;
  }, TX);

  const notices: Notice[] = others
    .filter((o) => o.kind === "APPLICATION")
    .map((o) => ({
      recipientId: o.profileId,
      actorId: null,
      type: "seat.filled",
      text: `The ${seat.role} seat on ${project.title} was filled.`,
      href: `/projects/${project.slug}`,
    }));
  if (request.kind === "APPLICATION") {
    notices.push({
      recipientId: profile.id,
      actorId: me.id,
      type: "seat.accepted",
      text: `gave you the ${seat.role} seat on ${project.title}.`,
      href: `/projects/${project.slug}/team`,
    });
  } else {
    for (const recipientId of await leads(project.id)) {
      notices.push({
        recipientId,
        actorId: me.id,
        type: "seat.accepted",
        text: `took the ${seat.role} seat on ${project.title}.`,
        href: `/projects/${project.slug}/team`,
      });
    }
  }
  await notify(notices);
}

export async function withdrawRequest(me: Profile, requestId: string) {
  const { count } = await getDb().seatRequest.updateMany({
    where: { id: requestId, senderId: me.id, status: "PENDING" },
    data: { status: "WITHDRAWN", pendingKey: null, decidedAt: new Date() },
  });
  if (count === 0) throw new ActionError("That request was already answered.");
}

/** Invites speak for the team, so they end when their sender no longer leads it. */
const withdrawInvites = (projectId: string, senderId: string) =>
  getDb().seatRequest.updateMany({
    where: { projectId, senderId, kind: "INVITE", status: "PENDING" },
    data: { status: "WITHDRAWN", pendingKey: null, decidedAt: new Date() },
  });

/** Leave a team, or remove someone as a lead. The seat opens again; the record stays. */
export async function endMembership(me: Profile, projectId: string, profileId: string) {
  const db = getDb();
  const mine = await requireMember(projectId, me, profileId === me.id ? "member" : "lead");
  const target = await db.projectMember.findUnique({
    where: { projectId_profileId: { projectId, profileId } },
    include: { project: { include: { conversation: true } } },
  });
  if (!target || target.leftAt) throw new ActionError("They're no longer on the team.");
  if (target.role === "OWNER")
    throw new ActionError("The owner can't leave. Archive the project instead.");
  if (target.role === "MAINTAINER" && target.id !== mine.id && mine.role !== "OWNER") {
    throw new ActionError("Only the owner can remove a maintainer.");
  }
  await db.$transaction([
    db.projectMember.update({
      where: { id: target.id },
      data: { leftAt: new Date(), role: "MEMBER" },
    }),
    withdrawInvites(projectId, profileId),
    db.seat.updateMany({ where: { memberId: target.id }, data: { memberId: null } }),
    db.task.updateMany({
      where: { projectId, assigneeId: profileId, status: { not: "DONE" } },
      data: { assigneeId: null },
    }),
    ...(target.project.conversation
      ? [
          db.conversationMember.updateMany({
            where: { conversationId: target.project.conversation.id, profileId },
            data: { leftAt: new Date() },
          }),
        ]
      : []),
  ]);
  if (profileId !== me.id) {
    await notify({
      recipientId: profileId,
      actorId: null,
      type: "team.removed",
      text: `You're no longer on the ${target.project.title} team.`,
      href: `/projects/${target.project.slug}`,
    });
  }
}

export async function setMemberRole(
  me: Profile,
  projectId: string,
  profileId: string,
  role: "MAINTAINER" | "MEMBER",
) {
  await requireMember(projectId, me, "owner");
  await getDb().$transaction([
    getDb().projectMember.updateMany({
      where: { projectId, profileId, leftAt: null, role: { not: "OWNER" } },
      data: { role },
    }),
    ...(role === "MEMBER" ? [withdrawInvites(projectId, profileId)] : []),
  ]);
}

// --- Task board -------------------------------------------------------------

export async function createTask(me: Profile, projectId: string, title: string) {
  await requireMember(projectId, me, "member");
  await getDb().task.create({ data: { projectId, title } });
}

export async function updateTask(
  me: Profile,
  taskId: string,
  change: { status?: TaskStatus; assigneeId?: string | null },
) {
  const db = getDb();
  const task = await db.task.findUnique({ where: { id: taskId }, include: { project: true } });
  if (!task) throw new ActionError("That task is gone.");
  await requireMember(task.projectId, me, "member");
  if (change.assigneeId) {
    const member = await db.projectMember.findUnique({
      where: { projectId_profileId: { projectId: task.projectId, profileId: change.assigneeId } },
    });
    if (!member || member.leftAt) throw new ActionError("They're not on the team.");
  }
  await db.task.update({ where: { id: taskId }, data: change });
  if (change.assigneeId && change.assigneeId !== task.assigneeId) {
    await notify({
      recipientId: change.assigneeId,
      actorId: me.id,
      type: "task.assigned",
      text: `gave you "${task.title}" on ${task.project.title}.`,
      href: `/projects/${task.project.slug}/team`,
    });
  }
}

export async function deleteTask(me: Profile, taskId: string) {
  const task = await getDb().task.findUnique({ where: { id: taskId } });
  if (!task) return;
  await requireMember(task.projectId, me, "member");
  await getDb().task.delete({ where: { id: taskId } });
}
