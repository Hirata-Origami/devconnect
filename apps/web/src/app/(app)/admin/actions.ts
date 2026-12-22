"use server";

import { getDb } from "@devconnect/db";
import { z } from "zod";
import { ActionError } from "@/server/errors";
import { resolveReport, setAccountStatus } from "@/server/moderation/service";
import { id, mutation, optionalText } from "@/server/mutation";

// Who may do what is decided inside each service: being on an /admin page grants nothing.

export const decideReport = mutation(
  {
    name: "admin.report",
    schema: z.object({
      reportId: id,
      decision: z.enum(["dismiss", "restore", "hide", "warn", "suspend", "ban"]),
      note: optionalText(500),
    }),
  },
  (me, { reportId, decision, note }) => resolveReport(me, reportId, decision, note),
);

export const changeAccount = mutation(
  {
    name: "admin.account",
    schema: z.object({
      profileId: id,
      change: z.enum(["suspend", "ban", "reinstate"]),
      note: optionalText(500),
    }),
  },
  async (me, { profileId, change, note }) => {
    const subject = await getDb().profile.findUnique({ where: { id: profileId } });
    if (!subject) throw new ActionError("That account is gone.");
    await setAccountStatus(me, subject, change, note);
  },
);

export const changeRole = mutation(
  {
    name: "admin.role",
    schema: z.object({ profileId: id, role: z.enum(["MEMBER", "MODERATOR"]) }),
  },
  async (me, { profileId, role }) => {
    if (me.platformRole !== "ADMIN") throw new ActionError("Only an admin can do that.");
    const db = getDb();
    const { count } = await db.profile.updateMany({
      where: { id: profileId, platformRole: { not: "ADMIN" }, ageBand: "ADULT" },
      data: { platformRole: role },
    });
    if (count === 0)
      throw new ActionError("Moderators have to be adults, and admins can't be changed here.");
    await db.auditLog.create({
      data: { actorId: me.id, action: `role.${role.toLowerCase()}`, subjectId: profileId },
    });
  },
);
