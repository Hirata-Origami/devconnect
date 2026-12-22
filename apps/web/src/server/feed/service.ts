import "server-only";
import { getDb, type Prisma, type Profile } from "@devconnect/db";
import { after } from "next/server";
import { contentCreated, inngest } from "@/inngest/client";
import { ActionError } from "../errors";
import { screenText } from "../moderation/rules";
import { notify } from "../notify";
import { blockedIds, connectionIds } from "../people/relations";
import { isStaff } from "../session";

const POSTS_PER_PAGE = 20;
const person = {
  select: { id: true, handle: true, displayName: true, avatarUrl: true, headline: true },
} as const;

/**
 * Queues the AI check for public content, once the response is on its way. The content is
 * live meanwhile; the hard rules already ran.
 */
export function queueScreening(
  type: "POST" | "COMMENT" | "PROJECT" | "PAGE",
  id: string,
  author: Profile,
): void {
  // Saves a pointless job. The job itself decides what may be sent (mayBeMinorsWriting).
  if (author.ageBand !== "ADULT") return;
  after(async () => {
    try {
      await inngest.send(contentCreated.create({ type, id }));
    } catch (error) {
      console.error("Could not queue screening", { type, id, error: String(error) });
    }
  });
}

/** Posts this person may read at all, wherever they appear. */
function readable(me: Profile, connected: string[], blocked: string[]): Prisma.PostWhereInput {
  return {
    hiddenAt: null,
    author: { accountStatus: { not: "BANNED" } },
    authorId: { notIn: blocked },
    AND: [
      { OR: [{ pageId: null }, { page: { hiddenAt: null } }] },
      { OR: [{ projectId: null }, { project: { hiddenAt: null } }] },
      // Adults don't come across posts by teens they aren't connected with.
      ...(me.ageBand === "ADULT"
        ? [
            {
              OR: [
                { author: { ageBand: "ADULT" as const } },
                { authorId: { in: [...connected, me.id] } },
              ],
            },
          ]
        : []),
    ],
  };
}

/** Comments this person may read: the same age and block rules as posts. */
function readableComments(
  me: Profile,
  { blocked, connected }: { blocked: string[]; connected: string[] },
): Prisma.CommentWhereInput {
  return {
    hiddenAt: null,
    author: { accountStatus: { not: "BANNED" } },
    authorId: { notIn: blocked },
    ...(me.ageBand === "ADULT" && !isStaff(me)
      ? {
          OR: [
            { author: { ageBand: "ADULT" as const } },
            { authorId: { in: [...connected, me.id] } },
          ],
        }
      : {}),
  };
}

const postInclude = (me: string, comments: Prisma.CommentWhereInput) =>
  ({
    author: person,
    page: { select: { slug: true, name: true } },
    project: { select: { slug: true, title: true } },
    cheers: { where: { profileId: me }, select: { profileId: true } },
    _count: { select: { cheers: true, comments: { where: comments } } },
  }) satisfies Prisma.PostInclude;

export type FeedPost = Prisma.PostGetPayload<{ include: ReturnType<typeof postInclude> }>;

export async function listPosts(
  me: Profile,
  scope:
    | { kind: "network" }
    | { kind: "everyone" }
    | { kind: "author" | "page" | "project"; id: string },
  before?: Date,
): Promise<{ posts: FeedPost[]; next: Date | null }> {
  const [connected, blocked] = await Promise.all([connectionIds(me.id), blockedIds(me.id)]);
  const from: Prisma.PostWhereInput =
    scope.kind === "network"
      ? {
          OR: [
            { authorId: { in: [me.id, ...connected] } },
            { author: { followers: { some: { followerId: me.id } } } },
            { page: { followers: { some: { followerId: me.id } } } },
            { project: { members: { some: { profileId: me.id, leftAt: null } } } },
          ],
        }
      : scope.kind === "author"
        ? { authorId: scope.id, pageId: null }
        : scope.kind === "page"
          ? { pageId: scope.id }
          : scope.kind === "project"
            ? { projectId: scope.id }
            : {};
  const rows = await getDb().post.findMany({
    where: {
      AND: [readable(me, connected, blocked), from, before ? { createdAt: { lt: before } } : {}],
    },
    include: postInclude(me.id, readableComments(me, { blocked, connected })),
    orderBy: { createdAt: "desc" },
    take: POSTS_PER_PAGE + 1,
  });
  const posts = rows.slice(0, POSTS_PER_PAGE);
  return { posts, next: rows.length > POSTS_PER_PAGE ? posts.at(-1)!.createdAt : null };
}

export async function getPost(me: Profile, id: string) {
  const [connected, blocked] = await Promise.all([connectionIds(me.id), blockedIds(me.id)]);
  const access = isStaff(me) ? {} : readable(me, connected, blocked);
  const comments = readableComments(me, { blocked, connected });
  return getDb().post.findFirst({
    where: { AND: [{ id }, access] },
    include: {
      ...postInclude(me.id, comments),
      comments: {
        where: comments,
        orderBy: { createdAt: "asc" },
        take: 200,
        include: { author: person },
      },
    },
  });
}

export async function createPost(
  me: Profile,
  input: { body: string; projectId: string | null; pageId: string | null },
) {
  const db = getDb();
  screenText(input.body);
  if (input.projectId) {
    const member = await db.projectMember.findFirst({
      where: { projectId: input.projectId, profileId: me.id, leftAt: null },
    });
    if (!member) throw new ActionError("You can only post updates for projects you're on.");
  }
  if (input.pageId && !(await db.page.findFirst({ where: { id: input.pageId, ownerId: me.id } }))) {
    throw new ActionError("You can only post as a Page you run.");
  }
  const post = await db.post.create({ data: { ...input, authorId: me.id } });
  queueScreening("POST", post.id, me);
  return post;
}

export async function deletePost(me: Profile, id: string) {
  const { count } = await getDb().post.deleteMany({ where: { id, authorId: me.id } });
  if (count === 0) throw new ActionError("You can only delete your own posts.");
}

async function requirePost(me: Profile, id: string) {
  const post = await getPost(me, id);
  if (!post) throw new ActionError("That post isn't available.");
  return post;
}

export async function setCheer(me: Profile, postId: string, on: boolean) {
  const db = getDb();
  if (!on) {
    await db.cheer.deleteMany({ where: { postId, profileId: me.id } });
    return;
  }
  const post = await requirePost(me, postId);
  const { count } = await db.cheer.createMany({
    data: { postId, profileId: me.id },
    skipDuplicates: true,
  });
  if (count > 0) {
    await notify({
      recipientId: post.authorId,
      actorId: me.id,
      type: "post.cheered",
      text: "cheered your post.",
      href: `/posts/${postId}`,
    });
  }
}

export async function addComment(me: Profile, postId: string, body: string) {
  const post = await requirePost(me, postId);
  screenText(body);
  const comment = await getDb().comment.create({ data: { postId, authorId: me.id, body } });
  queueScreening("COMMENT", comment.id, me);
  await notify({
    recipientId: post.authorId,
    actorId: me.id,
    type: "post.commented",
    text: "commented on your post.",
    href: `/posts/${postId}`,
  });
}

/** The comment's author, or the author of the post it's on. */
export async function deleteComment(me: Profile, id: string) {
  const { count } = await getDb().comment.deleteMany({
    where: { id, OR: [{ authorId: me.id }, { post: { authorId: me.id } }] },
  });
  if (count === 0) throw new ActionError("You can't delete that comment.");
}
