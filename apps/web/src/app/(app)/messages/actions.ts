"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import * as chat from "@/server/chat/service";
import { id, mutation } from "@/server/mutation";
import { requireProfile } from "@/server/session";

export const messagePerson = mutation(
  { name: "chat.open", schema: z.object({ profileId: id }) },
  async (me, { profileId }) => {
    redirect(`/messages/${await chat.openDirect(me, profileId)}`);
  },
);

export const createGroup = mutation(
  {
    name: "chat.group",
    schema: z.object({
      title: z.string().trim().min(1, "Name the group.").max(60),
      people: z
        .string("Pick at least two people.")
        .transform((v) => v.split(","))
        .pipe(z.array(id).max(30)),
    }),
    limit: { max: 10, windowSec: 3600 },
  },
  async (me, { title, people }) => {
    redirect(`/messages/${await chat.createGroup(me, title, people)}`);
  },
);

export const sendMessage = mutation(
  {
    name: "chat.send",
    schema: z.object({
      conversationId: id,
      body: z
        .string()
        .trim()
        .min(1, "Write a message.")
        .max(4000, "Keep it under 4000 characters."),
    }),
    limit: { max: 40, windowSec: 60 },
  },
  (me, { conversationId, body }) => chat.sendMessage(me, conversationId, body),
);

export const deleteMessage = mutation(
  { name: "chat.delete", schema: z.object({ messageId: id }) },
  (me, { messageId }) => chat.deleteMessage(me, messageId),
);

export const leaveGroup = mutation(
  { name: "chat.leave", schema: z.object({ conversationId: id }) },
  async (me, { conversationId }) => {
    await chat.leaveGroup(me, conversationId);
    redirect("/messages");
  },
);

export async function markRead(conversationId: string): Promise<void> {
  const { profile } = await requireProfile();
  const parsed = id.safeParse(conversationId);
  if (!parsed.success) return;
  await chat.markRead(profile, parsed.data);
  refresh();
}
