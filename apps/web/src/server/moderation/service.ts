import "server-only";
import { getDb, type Profile, type TargetType } from "@devconnect/db";
import type { ReportReason } from "@/lib/report-reasons";
import { ActionError, isUniqueViolation } from "../errors";
import { notify } from "../notify";
import { isStaff } from "../session";

interface Target {
  createdAt: Date;
  subjectId: string;
  snapshot: string;
  href: string | null;
  hidden: boolean;
}

/** The content behind a report, who answers for it, and where to see it. */
export async function loadTarget(type: TargetType, id: string): Promise<Target | null> {
  const db = getDb();
  const where = { id };
  switch (type) {
    case "PROFILE": {
      const p = await db.profile.findUnique({ where });
      return (
        p && {
          createdAt: p.createdAt,
          subjectId: p.id,
          snapshot: [p.displayName, p.headline, p.bio].filter(Boolean).join("\n"),
          href: `/u/${p.handle}`,
          hidden: false,
        }
      );
    }
    case "PROJECT": {
      const p = await db.project.findUnique({ where });
      return (
        p && {
          createdAt: p.createdAt,
          subjectId: p.ownerId,
          snapshot: [p.title, p.pitch, p.description].join("\n"),
          href: `/projects/${p.slug}`,
          hidden: !!p.hiddenAt,
        }
      );
    }
    case "PAGE": {
      const p = await db.page.findUnique({ where });
      return (
        p && {
          createdAt: p.createdAt,
          subjectId: p.ownerId,
          snapshot: `${p.name}\n${p.about}`,
          href: `/pages/${p.slug}`,
          hidden: !!p.hiddenAt,
        }
      );
    }
    case "POST": {
      const p = await db.post.findUnique({ where });
      return (
        p && {
          createdAt: p.createdAt,
          subjectId: p.authorId,
          snapshot: p.body,
          href: `/posts/${p.id}`,
          hidden: !!p.hiddenAt,
        }
      );
    }
    case "COMMENT": {
      const c = await db.comment.findUnique({ where });
      return (
        c && {
          createdAt: c.createdAt,
          subjectId: c.authorId,
          snapshot: c.body,
          href: `/posts/${c.postId}`,
          hidden: !!c.hiddenAt,
        }
      );
    }
    case "REVIEW": {
      const r = await db.review.findUnique({
        where,
        include: { to: { select: { handle: true } } },
      });
      return (
        r && {
          createdAt: r.createdAt,
          subjectId: r.fromId,
          snapshot: r.body,
          href: `/u/${r.to.handle}`,
          hidden: !!r.hiddenAt,
        }
      );
    }
    case "MESSAGE": {
      const m = await db.message.findUnique({ where });
      return (
        m && {
          createdAt: m.createdAt,
          subjectId: m.senderId,
          snapshot: m.body,
          href: null,
          hidden: !!m.hiddenAt,
        }
      );
    }
  }
}

async function setHidden(type: TargetType, id: string, hidden: boolean): Promise<void> {
  const db = getDb();
  const where = { id };
  const data = { hiddenAt: hidden ? new Date() : null };
  switch (type) {
    case "PROJECT":
      await db.project.updateMany({ where, data });
      return;
    case "PAGE":
      await db.page.updateMany({ where, data });
      return;
    case "POST":
      await db.post.updateMany({ where, data });
      return;
    case "COMMENT":
      await db.comment.updateMany({ where, data });
      return;
    case "REVIEW":
      await db.review.updateMany({ where, data });
      return;
    case "MESSAGE":
      await db.message.updateMany({ where, data });
      return;
    case "PROFILE":
      // A profile isn't hidden: clear the free text and let account actions do the rest.
      if (hidden)
        await db.profile.updateMany({
          where,
          data: { headline: null, bio: null, websiteUrl: null },
        });
  }
}

export async function report(
  me: Profile,
  input: { type: TargetType; id: string; reason: ReportReason; detail: string | null },
): Promise<void> {
  const db = getDb();
  const target = await loadTarget(input.type, input.id);
  if (!target) throw new ActionError("That's already gone.");
  if (target.subjectId === me.id) throw new ActionError("That's yours. You can edit or delete it.");
  if (input.type === "MESSAGE") {
    const mine = await db.conversationMember.findFirst({
      where: { profileId: me.id, conversation: { messages: { some: { id: input.id } } } },
    });
    if (!mine) throw new ActionError("That's already gone.");
  }
  try {
    await db.report.create({
      data: {
        source: "PERSON",
        reporterId: me.id,
        targetType: input.type,
        targetId: input.id,
        subjectId: target.subjectId,
        reason: input.reason,
        detail: input.detail,
        snapshot: target.snapshot.slice(0, 8000),
        openKey: `${me.id}:${input.type}:${input.id}`,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error))
      throw new ActionError("You've already reported this. A moderator will look at it.");
    throw error;
  }
}

/** Files what the AI check found, hiding it first when the check is sure. */
export async function reportFromAi(
  type: TargetType,
  id: string,
  finding: { reason: ReportReason; hide: boolean; note: string },
): Promise<void> {
  const db = getDb();
  const target = await loadTarget(type, id);
  if (!target) return;
  if (finding.hide) await setHidden(type, id, true);
  await db.report.createMany({
    data: {
      source: "AI",
      targetType: type,
      targetId: id,
      subjectId: target.subjectId,
      reason: finding.reason,
      detail: finding.note,
      snapshot: target.snapshot.slice(0, 8000),
      openKey: `ai:${type}:${id}`,
    },
    skipDuplicates: true,
  });
  await db.auditLog.create({
    data: {
      action: finding.hide ? "ai.hide" : "ai.flag",
      targetType: type,
      targetId: id,
      subjectId: target.subjectId,
      note: finding.note,
    },
  });
}

export type Decision = "dismiss" | "restore" | "hide" | "warn" | "suspend" | "ban";
const SUSPEND_DAYS = 7;

/** Moderators act on members; only an admin acts on other staff. Nobody acts on themselves. */
export function canModerate(
  actor: Pick<Profile, "id" | "platformRole">,
  subject: Pick<Profile, "id" | "platformRole">,
): boolean {
  if (actor.id === subject.id || !isStaff(actor)) return false;
  return subject.platformRole === "MEMBER" || actor.platformRole === "ADMIN";
}

export async function resolveReport(
  me: Profile,
  reportId: string,
  decision: Decision,
  note: string | null,
) {
  if (!isStaff(me)) throw new ActionError("Only moderators can do that.");
  const db = getDb();
  const found = await db.report.findUnique({ where: { id: reportId }, include: { subject: true } });
  if (!found || found.status !== "OPEN")
    throw new ActionError("Another moderator already handled this.");
  const { subject, targetType, targetId } = found;
  if (!canModerate(me, subject)) throw new ActionError("An admin has to handle this one.");

  if (decision === "restore") await setHidden(targetType, targetId, false);
  if (["hide", "warn", "suspend", "ban"].includes(decision))
    await setHidden(targetType, targetId, true);
  if (decision === "suspend" || decision === "ban") {
    await setAccountStatus(me, subject, decision, note);
  }
  await db.$transaction([
    // Everyone who reported the same thing gets the same answer.
    db.report.updateMany({
      where: { targetType, targetId, status: "OPEN" },
      data: {
        status: decision === "dismiss" || decision === "restore" ? "DISMISSED" : "ACTIONED",
        openKey: null,
        resolvedById: me.id,
        resolvedAt: new Date(),
      },
    }),
    db.auditLog.create({
      data: {
        actorId: me.id,
        action: `report.${decision}`,
        targetType,
        targetId,
        subjectId: subject.id,
        note,
      },
    }),
  ]);
  if (decision === "hide" || decision === "warn") {
    await notify({
      recipientId: subject.id,
      actorId: null,
      type: "moderation.action",
      text:
        decision === "warn"
          ? "A moderator removed something you posted. If it happens again your account may be suspended."
          : "A moderator removed something you posted because it breaks the community rules.",
      href: "/rules",
    });
  }
}

export async function setAccountStatus(
  me: Profile,
  subject: Profile,
  action: "suspend" | "ban" | "reinstate",
  note: string | null,
) {
  if (!canModerate(me, subject)) throw new ActionError("An admin has to handle this one.");
  const db = getDb();
  await db.$transaction([
    db.profile.update({
      where: { id: subject.id },
      data:
        action === "reinstate"
          ? { accountStatus: "ACTIVE", suspendedUntil: null }
          : action === "ban"
            ? { accountStatus: "BANNED", suspendedUntil: null }
            : {
                accountStatus: "SUSPENDED",
                suspendedUntil: new Date(Date.now() + SUSPEND_DAYS * 86_400_000),
              },
    }),
    db.auditLog.create({
      data: { actorId: me.id, action: `account.${action}`, subjectId: subject.id, note },
    }),
  ]);
}

/** Whether this person was under 18 on that day. */
export function wasMinor(birthDate: Date, on: Date): boolean {
  const eighteenth = new Date(birthDate);
  eighteenth.setUTCFullYear(eighteenth.getUTCFullYear() + 18);
  return on < eighteenth;
}

/**
 * Whether any of this may be a minor's writing, which is never sent to an AI provider.
 * Decided from facts that don't change later: how old the owner was when it was created,
 * and a permanent mark on projects. Editing, leaving, deleting an account or turning 18
 * can't undo them.
 */
export async function mayBeMinorsWriting(
  type: TargetType,
  id: string,
  target: Pick<Target, "subjectId" | "createdAt">,
): Promise<boolean> {
  const db = getDb();
  const [subject, project] = await Promise.all([
    db.profile.findUnique({
      where: { id: target.subjectId },
      select: { ageBand: true, birthDate: true },
    }),
    type === "PROJECT"
      ? db.project.findUnique({ where: { id }, select: { hadMinor: true } })
      : { hadMinor: false },
  ]);
  if (!subject || !project) return true;
  return (
    subject.ageBand !== "ADULT" || project.hadMinor || wasMinor(subject.birthDate, target.createdAt)
  );
}
