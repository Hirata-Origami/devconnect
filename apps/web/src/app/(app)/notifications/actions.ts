"use server";

import { getDb } from "@devconnect/db";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireProfile } from "@/server/session";

export async function markNoticesSeen(until: string): Promise<void> {
  const { profile } = await requireProfile();
  const date = z.coerce.date().safeParse(until);
  if (!date.success) return;
  await getDb().notification.updateMany({
    where: { recipientId: profile.id, readAt: null, createdAt: { lte: date.data } },
    data: { readAt: new Date() },
  });
  refresh();
}
