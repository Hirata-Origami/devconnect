import { getDb } from "@devconnect/db";
import { ActionError } from "@/server/errors";
import { rateLimit } from "@/server/rate-limit";
import { requireProfile } from "@/server/session";

/** Everything the signed-in person wrote or that describes them, as one JSON file. */
export async function GET(): Promise<Response> {
  const { user, profile } = await requireProfile();
  try {
    await rateLimit("account.export", profile.id, 5, 3600);
  } catch (error) {
    if (error instanceof ActionError) return new Response(error.message, { status: 429 });
    throw error;
  }
  const db = getDb();
  const own = { profileId: profile.id };
  const [
    github,
    repos,
    skills,
    memberships,
    projects,
    seatRequests,
    connections,
    follows,
    pages,
    messages,
    posts,
  ] = await Promise.all([
    db.gitHubConnection.findUnique({ where: own }),
    db.gitHubRepo.findMany({ where: own }),
    db.skill.findMany({ where: own }),
    db.projectMember.findMany({ where: own }),
    db.project.findMany({ where: { ownerId: profile.id }, include: { seats: true, tasks: true } }),
    db.seatRequest.findMany({ where: own }),
    db.connection.findMany({ where: { OR: [{ lowId: profile.id }, { highId: profile.id }] } }),
    db.profileFollow.findMany({ where: { followerId: profile.id } }),
    db.page.findMany({ where: { ownerId: profile.id } }),
    db.message.findMany({ where: { senderId: profile.id, deletedAt: null } }),
    db.post.findMany({ where: { authorId: profile.id } }),
  ]);
  const [comments, vouchesGiven, reviewsGiven, notifications] = await Promise.all([
    db.comment.findMany({ where: { authorId: profile.id } }),
    db.endorsement.findMany({ where: { fromId: profile.id } }),
    db.review.findMany({ where: { fromId: profile.id } }),
    db.notification.findMany({ where: { recipientId: profile.id } }),
  ]);
  const data = {
    exportedAt: new Date(),
    email: user.email,
    profile,
    github,
    repos,
    skills,
    memberships,
    projects,
    seatRequests,
    connections,
    follows,
    pages,
    messages,
    posts,
    comments,
    vouchesGiven,
    reviewsGiven,
    notifications,
  };
  const body = JSON.stringify(
    data,
    (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v),
    2,
  );
  return new Response(body, {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="devconnect-${profile.handle}.json"`,
      "cache-control": "no-store",
    },
  });
}
