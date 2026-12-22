import "server-only";
import { getDb } from "@devconnect/db";
import { after } from "next/server";
import { sendPush } from "./push";
import { pingUser } from "./realtime";

export interface Notice {
  recipientId: string;
  actorId: string | null;
  type: string;
  /** Reads after the actor's name ("asked to join Tidewatch."), or stands alone without one. */
  text: string;
  href: string;
}

/** Records notifications, then pings open tabs and phones. Never fails the action behind it. */
export async function notify(notices: Notice | Notice[]): Promise<void> {
  const list = (Array.isArray(notices) ? notices : [notices]).filter(
    (n) => n.recipientId !== n.actorId,
  );
  if (list.length === 0) return;
  const db = getDb();
  try {
    await db.notification.createMany({ data: list });
  } catch (error) {
    console.error("Could not notify", { types: list.map((n) => n.type), error: String(error) });
    return;
  }
  after(async () => {
    const actorIds = [...new Set(list.flatMap((n) => n.actorId ?? []))];
    const actors = await db.profile.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, displayName: true },
    });
    const names = new Map(actors.map((a) => [a.id, a.displayName]));
    await Promise.all([
      pingUser(list.map((n) => n.recipientId)),
      sendPush(
        list.map((n) => ({
          profileId: n.recipientId,
          body: n.actorId ? `${names.get(n.actorId) ?? "Someone"} ${n.text}` : n.text,
          href: n.href,
        })),
      ),
    ]);
  });
}
