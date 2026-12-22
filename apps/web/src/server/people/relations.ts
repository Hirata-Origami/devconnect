import "server-only";
import { getDb } from "@devconnect/db";
import { cache } from "react";
import type { Relation } from "./policy";

export function pairKey(a: string, b: string): { lowId: string; highId: string } {
  return a < b ? { lowId: a, highId: b } : { lowId: b, highId: a };
}

const NONE: Relation = { blocked: false, connected: false, sharedTeam: false };

/** How `me` relates to each of `others`, in three queries however long the list. */
export async function relationsWith(
  me: string,
  others: string[],
): Promise<(id: string) => Relation> {
  const ids = [...new Set(others)].filter((id) => id !== me);
  if (ids.length === 0) return () => NONE;
  const db = getDb();
  const [blocks, connections, teammates] = await Promise.all([
    db.block.findMany({
      where: {
        OR: [
          { blockerId: me, blockedId: { in: ids } },
          { blockedId: me, blockerId: { in: ids } },
        ],
      },
    }),
    db.connection.findMany({
      where: {
        status: "ACCEPTED",
        OR: [
          { lowId: me, highId: { in: ids } },
          { highId: me, lowId: { in: ids } },
        ],
      },
      select: { lowId: true, highId: true },
    }),
    db.projectMember.findMany({
      where: {
        profileId: { in: ids },
        leftAt: null,
        project: { members: { some: { profileId: me, leftAt: null } } },
      },
      select: { profileId: true },
    }),
  ]);
  const other = (a: string, b: string) => (a === me ? b : a);
  const blocked = new Set(blocks.map((b) => other(b.blockerId, b.blockedId)));
  const connected = new Set(connections.map((c) => other(c.lowId, c.highId)));
  const team = new Set(teammates.map((t) => t.profileId));
  return (id) => ({
    blocked: blocked.has(id),
    connected: connected.has(id),
    sharedTeam: team.has(id),
  });
}

export async function relationBetween(a: string, b: string): Promise<Relation> {
  return (await relationsWith(a, [b]))(b);
}

/** Everyone who blocked this person or whom they blocked. Asked once per page render. */
export const blockedIds = cache(async (me: string): Promise<string[]> => {
  const rows = await getDb().block.findMany({
    where: { OR: [{ blockerId: me }, { blockedId: me }] },
  });
  return rows.map((r) => (r.blockerId === me ? r.blockedId : r.blockerId));
});

/** Ids of the people this person is connected with. Asked once per page render. */
export const connectionIds = cache(async (me: string): Promise<string[]> => {
  const rows = await getDb().connection.findMany({
    where: { status: "ACCEPTED", OR: [{ lowId: me }, { highId: me }] },
    select: { lowId: true, highId: true },
  });
  return rows.map((c) => (c.lowId === me ? c.highId : c.lowId));
});
