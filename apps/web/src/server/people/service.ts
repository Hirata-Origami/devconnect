import "server-only";
import { randomBytes } from "node:crypto";
import { getDb, type Profile } from "@devconnect/db";
import { ActionError, assertAllowed, isUniqueViolation } from "../errors";
import { queueScreening } from "../feed/service";
import { screenText } from "../moderation/rules";
import { notify } from "../notify";
import { slugify } from "../projects/schema";
import { canConnect, canFollow } from "./policy";
import { pairKey, relationBetween } from "./relations";

async function activeProfile(id: string): Promise<Profile> {
  const profile = await getDb().profile.findUnique({ where: { id } });
  if (!profile || profile.accountStatus === "BANNED")
    throw new ActionError("This person isn't available.");
  return profile;
}

/** Sends a request, or accepts theirs if they asked first. */
export async function connect(me: Profile, targetId: string, note: string | null): Promise<string> {
  const db = getDb();
  const target = await activeProfile(targetId);
  const key = pairKey(me.id, target.id);
  const existing = await db.connection.findUnique({ where: { lowId_highId: key } });
  if (existing?.status === "PENDING" && existing.requestedById === target.id) {
    await respondToConnection(me, target.id, true);
    return `You and ${target.displayName} are connected.`;
  }
  if (existing?.status === "PENDING") throw new ActionError("You've already sent a request.");
  assertAllowed(canConnect(me, target, await relationBetween(me.id, target.id)));
  screenText(note);
  try {
    await db.connection.create({ data: { ...key, requestedById: me.id, note } });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ActionError("There's already a request between you.");
    throw error;
  }
  await notify({
    recipientId: target.id,
    actorId: me.id,
    type: "connection.requested",
    text: "wants to connect.",
    href: "/network",
  });
  return "Request sent.";
}

export async function respondToConnection(me: Profile, otherId: string, accept: boolean) {
  const db = getDb();
  const where = { ...pairKey(me.id, otherId), status: "PENDING" as const, requestedById: otherId };
  if (!accept) {
    // Quietly removed: the sender isn't told.
    await db.connection.deleteMany({ where });
    return;
  }
  if ((await relationBetween(me.id, otherId)).blocked)
    throw new ActionError("This person isn't available.");
  const { count } = await db.connection.updateMany({
    where,
    data: { status: "ACCEPTED", acceptedAt: new Date() },
  });
  if (count === 0) throw new ActionError("That request is no longer open.");
  await notify({
    recipientId: otherId,
    actorId: me.id,
    type: "connection.accepted",
    text: "accepted your request. You're connected.",
    href: `/u/${me.handle}`,
  });
}

/** Withdraws a sent request or ends a connection. */
export async function disconnect(me: Profile, otherId: string) {
  const key = pairKey(me.id, otherId);
  await getDb().connection.deleteMany({
    where: { ...key, OR: [{ status: "ACCEPTED" }, { requestedById: me.id }] },
  });
}

export async function setFollow(me: Profile, targetId: string, follow: boolean) {
  const db = getDb();
  const key = { followerId: me.id, followedId: targetId };
  if (!follow) {
    await db.profileFollow.deleteMany({ where: key });
    return;
  }
  const target = await activeProfile(targetId);
  assertAllowed(canFollow(me, target, await relationBetween(me.id, target.id)));
  const { count } = await db.profileFollow.createMany({ data: key, skipDuplicates: true });
  if (count > 0) {
    await notify({
      recipientId: targetId,
      actorId: me.id,
      type: "follow.new",
      text: "follows you now.",
      href: `/u/${me.handle}`,
    });
  }
}

/** Ends every tie at once. The blocked person isn't told. */
export async function setBlock(me: Profile, targetId: string, block: boolean) {
  if (targetId === me.id) throw new ActionError("You can't block yourself.");
  const db = getDb();
  const key = { blockerId: me.id, blockedId: targetId };
  if (!block) {
    await db.block.deleteMany({ where: key });
    return;
  }
  const between = [
    { profileId: me.id, senderId: targetId },
    { profileId: targetId, senderId: me.id },
  ];
  await db.$transaction([
    db.block.createMany({ data: key, skipDuplicates: true }),
    db.connection.deleteMany({ where: pairKey(me.id, targetId) }),
    db.profileFollow.deleteMany({
      where: {
        OR: [
          { followerId: me.id, followedId: targetId },
          { followerId: targetId, followedId: me.id },
        ],
      },
    }),
    db.seatRequest.updateMany({
      where: {
        status: "PENDING",
        OR: [
          ...between,
          { profileId: me.id, project: { ownerId: targetId } },
          { profileId: targetId, project: { ownerId: me.id } },
        ],
      },
      data: { status: "WITHDRAWN", pendingKey: null, decidedAt: new Date() },
    }),
  ]);
}

// --- Pages --------------------------------------------------------------------

export async function createPage(
  me: Profile,
  input: { name: string; about: string; websiteUrl: string | null },
) {
  screenText(input.name, input.about);
  if ((await getDb().page.count({ where: { ownerId: me.id } })) >= 5) {
    throw new ActionError("You can run up to five Pages.");
  }
  const base = slugify(input.name);
  for (const slug of [base, `${base}-${randomBytes(3).toString("hex")}`]) {
    try {
      const page = await getDb().page.create({ data: { ...input, slug, ownerId: me.id } });
      queueScreening("PAGE", page.id, me);
      return page;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  throw new ActionError("That name is taken. Try a slightly different one.");
}

export async function updatePage(
  me: Profile,
  pageId: string,
  input: { name: string; about: string; websiteUrl: string | null },
) {
  screenText(input.name, input.about);
  const { count } = await getDb().page.updateMany({
    where: { id: pageId, ownerId: me.id },
    data: input,
  });
  if (count === 0) throw new ActionError("Only the Page's owner can change it.");
  queueScreening("PAGE", pageId, me);
}

export async function setPageFollow(me: Profile, pageId: string, follow: boolean) {
  const db = getDb();
  const key = { followerId: me.id, pageId };
  if (!follow) {
    await db.pageFollow.deleteMany({ where: key });
    return;
  }
  const page = await db.page.findFirst({ where: { id: pageId, hiddenAt: null } });
  if (!page || (await relationBetween(me.id, page.ownerId)).blocked) {
    throw new ActionError("This Page isn't available.");
  }
  await db.pageFollow.createMany({ data: key, skipDuplicates: true });
}
