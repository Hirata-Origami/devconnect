import "server-only";
import { after } from "next/server";
import { getDb, type Profile } from "@devconnect/db";
import { ActionError, assertAllowed, isUniqueViolation } from "../errors";
import { screenText } from "../moderation/rules";
import { canMessage, groupConflict } from "../people/policy";
import { pairKey, relationBetween, relationsWith } from "../people/relations";
import { sendPush } from "../push";
import { pingConversation, pingUser } from "../realtime";

const PAGE = 50;
const MAX_GROUP = 20;

/** The conversation, if this person is currently in it. */
export async function requireConversation(me: Profile, conversationId: string) {
  const conversation = await getDb().conversation.findFirst({
    where: { id: conversationId, members: { some: { profileId: me.id, leftAt: null } } },
    include: {
      members: { where: { leftAt: null }, include: { profile: true } },
      project: { select: { slug: true, title: true, hiddenAt: true } },
    },
  });
  if (!conversation) throw new ActionError("That conversation isn't available.");
  return conversation;
}

/** Opens the one direct thread between two people, creating it the first time. */
export async function openDirect(me: Profile, targetId: string): Promise<string> {
  const db = getDb();
  const target = await db.profile.findUnique({ where: { id: targetId } });
  if (!target) throw new ActionError("This person isn't available.");
  assertAllowed(canMessage(me, target, await relationBetween(me.id, target.id)));
  const { lowId, highId } = pairKey(me.id, target.id);
  const directKey = `${lowId}:${highId}`;
  const existing = await db.conversation.findUnique({ where: { directKey } });
  if (existing) return existing.id;
  try {
    const created = await db.conversation.create({
      data: {
        kind: "DIRECT",
        directKey,
        members: { create: [{ profileId: lowId }, { profileId: highId }] },
      },
    });
    return created.id;
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return (await db.conversation.findUniqueOrThrow({ where: { directKey } })).id;
  }
}

export async function createGroup(
  me: Profile,
  title: string,
  memberIds: string[],
): Promise<string> {
  const db = getDb();
  const ids = [...new Set(memberIds)].filter((x) => x !== me.id);
  if (ids.length < 2)
    throw new ActionError("Pick at least two people. For one person, send a message.");
  if (ids.length >= MAX_GROUP) throw new ActionError(`Groups hold up to ${MAX_GROUP} people.`);
  screenText(title);
  const people = [
    me,
    ...(await db.profile.findMany({ where: { id: { in: ids }, accountStatus: "ACTIVE" } })),
  ];
  const mine = await relationsWith(me.id, ids);
  if (people.length !== ids.length + 1 || ids.some((x) => !mine(x).connected)) {
    throw new ActionError("You can only add people you're connected with.");
  }
  // Every pair is checked, so a group can't be a way around a block or the age rules.
  const lookups = new Map(
    await Promise.all(
      people.map(
        async (p) =>
          [
            p.id,
            await relationsWith(
              p.id,
              people.map((q) => q.id),
            ),
          ] as const,
      ),
    ),
  );
  if (groupConflict(people, (a, b) => lookups.get(a.id)!(b.id))) {
    throw new ActionError("These people can't all be in one group.");
  }
  const group = await db.conversation.create({
    data: { kind: "GROUP", title, members: { create: people.map((p) => ({ profileId: p.id })) } },
  });
  await pingUser(ids);
  return group.id;
}

export async function leaveGroup(me: Profile, conversationId: string) {
  const conversation = await requireConversation(me, conversationId);
  if (conversation.kind !== "GROUP") throw new ActionError("You can only leave group chats.");
  await getDb().conversationMember.update({
    where: { conversationId_profileId: { conversationId, profileId: me.id } },
    data: { leftAt: new Date() },
  });
}

type OpenConversation = Awaited<ReturnType<typeof requireConversation>>;

/** Why this person can't write here now, or null. Team rooms stay open to the whole team. */
export async function whyClosed(
  me: Profile,
  conversation: OpenConversation,
): Promise<string | null> {
  if (conversation.kind === "PROJECT") return null;
  const others = conversation.members.filter((m) => m.profileId !== me.id).map((m) => m.profile);
  const relation = await relationsWith(
    me.id,
    others.map((o) => o.id),
  );
  if (conversation.kind === "DIRECT") {
    const other = others[0];
    if (!other) return "This person isn't available.";
    const verdict = canMessage(me, other, relation(other.id));
    return verdict.ok ? null : verdict.reason;
  }
  // A group can't outlive the rules it was made under.
  const conflict = others.some((o) => groupConflict([me, o], () => relation(o.id)));
  return conflict ? "You can't write in this group any more." : null;
}

export async function sendMessage(me: Profile, conversationId: string, body: string) {
  const conversation = await requireConversation(me, conversationId);
  // Checked on every message: a block or a removed connection closes the thread at once.
  const closed = await whyClosed(me, conversation);
  if (closed) throw new ActionError(closed);
  screenText(body);
  const now = new Date();
  const db = getDb();
  await db.$transaction([
    db.message.create({ data: { conversationId, senderId: me.id, body, createdAt: now } }),
    db.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: now } }),
    db.conversationMember.update({
      where: { conversationId_profileId: { conversationId, profileId: me.id } },
      data: { lastReadAt: now },
    }),
  ]);
  const others = conversation.members.filter((m) => m.profileId !== me.id);
  after(() =>
    Promise.all([
      pingConversation(conversationId),
      pingUser(others.map((m) => m.profileId)),
      // One push per unread stretch, without the text: it may show on a locked screen.
      sendPush(
        others
          .filter((m) => m.lastReadAt >= conversation.lastMessageAt)
          .map((m) => ({
            profileId: m.profileId,
            body: `${me.displayName} sent you a message.`,
            href: `/messages/${conversationId}`,
          })),
      ),
    ]),
  );
}

export async function deleteMessage(me: Profile, messageId: string) {
  const message = await getDb().message.findUnique({ where: { id: messageId } });
  if (!message || message.senderId !== me.id)
    throw new ActionError("You can only delete your own messages.");
  await getDb().message.update({ where: { id: messageId }, data: { deletedAt: new Date() } });
  after(() => pingConversation(message.conversationId));
}

export async function markRead(me: Profile, conversationId: string) {
  await getDb().conversationMember.updateMany({
    where: { conversationId, profileId: me.id },
    data: { lastReadAt: new Date() },
  });
}

export interface ChatMessage {
  id: string;
  senderId: string;
  body: string | null;
  at: string;
}

/** Newest page first from the database, returned oldest to newest for display. */
export async function listMessages(me: Profile, conversationId: string, before?: Date) {
  await requireConversation(me, conversationId);
  const rows = await getDb().message.findMany({
    where: { conversationId, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: "desc" },
    take: PAGE + 1,
  });
  const messages = rows.slice(0, PAGE).map((m): ChatMessage => ({
    id: m.id,
    senderId: m.senderId,
    body: m.deletedAt || m.hiddenAt ? null : m.body,
    at: m.createdAt.toISOString(),
  }));
  return { messages: messages.reverse(), hasMore: rows.length > PAGE };
}

export async function unreadConversations(me: string): Promise<number> {
  const rows = await getDb().$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM app."ConversationMember" m
    WHERE m."profileId" = ${me}::uuid AND m."leftAt" IS NULL AND EXISTS (
      SELECT 1 FROM app."Message" x WHERE x."conversationId" = m."conversationId"
        AND x."createdAt" > m."lastReadAt" AND x."senderId" <> m."profileId" AND x."deletedAt" IS NULL
        AND x."hiddenAt" IS NULL)`;
  return rows[0]?.n ?? 0;
}

/** The inbox, most recent first, with the last message and whether it's unread. */
export async function listConversations(me: Profile) {
  const rows = await getDb().conversationMember.findMany({
    where: { profileId: me.id, leftAt: null },
    orderBy: { conversation: { lastMessageAt: "desc" } },
    take: 60,
    include: {
      conversation: {
        include: {
          members: {
            where: { leftAt: null },
            include: {
              profile: { select: { id: true, displayName: true, handle: true, avatarUrl: true } },
            },
          },
          messages: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      },
    },
  });
  return rows.map(({ conversation: c, lastReadAt }) => {
    const last = c.messages[0];
    const others = c.members.filter((m) => m.profileId !== me.id).map((m) => m.profile);
    return {
      id: c.id,
      kind: c.kind,
      title: c.title || others.map((o) => o.displayName).join(", ") || "Someone who left",
      others,
      preview: last
        ? last.deletedAt || last.hiddenAt
          ? "Message deleted"
          : last.body
        : "No messages yet",
      at: c.lastMessageAt,
      unread: !!last && last.senderId !== me.id && last.createdAt > lastReadAt,
    };
  });
}
