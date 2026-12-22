import { getDb } from "@devconnect/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton, ActionForm, Submit } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { PostList } from "@/components/post-list";
import { Prose } from "@/components/prose";
import { ReportButton } from "@/components/report-button";
import { card, heading, title } from "@/components/ui";
import { listPosts } from "@/server/feed/service";
import { blockedIds } from "@/server/people/relations";
import { isStaff, requireProfile } from "@/server/session";
import { setPageFollow } from "../../actions";
import { updatePage } from "../actions";
import { PageFields } from "../page-fields";

export const metadata: Metadata = { title: "Page" };

export default async function PagePage({ params }: PageProps<"/pages/[slug]">) {
  const { profile } = await requireProfile();
  const page = await getDb().page.findUnique({
    where: { slug: (await params).slug },
    include: {
      owner: { select: { accountStatus: true } },
      followers: { where: { followerId: profile.id } },
      _count: { select: { followers: true } },
    },
  });
  if (!page) notFound();
  const own = page.ownerId === profile.id;
  if (!own && !isStaff(profile)) {
    if (page.hiddenAt || page.owner.accountStatus === "BANNED") notFound();
    if ((await blockedIds(profile.id)).includes(page.ownerId)) notFound();
  }
  const { posts } = await listPosts(profile, { kind: "page", id: page.id });
  const following = page.followers.length > 0;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      {page.hiddenAt && (
        <p
          role="status"
          className="bg-danger-soft text-danger rounded-control p-4 text-sm font-medium"
        >
          Moderators have hidden this Page.
        </p>
      )}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <Avatar person={{ displayName: page.name }} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h1 className={`${title} break-words`}>{page.name}</h1>
          <p className="text-ink-quiet text-sm">
            {page._count.followers} {page._count.followers === 1 ? "follower" : "followers"}
          </p>
          <Prose text={page.about} />
          {page.websiteUrl && (
            <a
              href={page.websiteUrl}
              rel="noopener noreferrer nofollow ugc"
              className="font-semibold break-all underline underline-offset-4"
            >
              {page.websiteUrl.replace("https://", "")}
            </a>
          )}
        </div>
        {!own && (
          <ActionButton
            action={setPageFollow}
            hidden={{ pageId: page.id, on: following ? "no" : "yes" }}
            tone={following ? "secondary" : "primary"}
          >
            {following ? "Unfollow" : "Follow"}
          </ActionButton>
        )}
      </header>
      {own && (
        <details className={card}>
          <summary className="min-h-11 cursor-pointer content-center font-semibold">
            Edit this Page
          </summary>
          <ActionForm
            action={updatePage}
            hidden={{ pageId: page.id }}
            className="flex flex-col gap-5 pt-4"
          >
            <PageFields page={page} />
            <Submit>Save changes</Submit>
          </ActionForm>
        </details>
      )}
      <section className={`${card} flex flex-col gap-5`} aria-labelledby="posts">
        <h2 id="posts" className={heading}>
          Posts
        </h2>
        {posts.length > 0 ? (
          <PostList posts={posts} me={profile.id} />
        ) : (
          <p className="text-ink-quiet">
            {own
              ? "Nothing posted yet. Choose this Page under Post as on your feed."
              : "Nothing posted yet."}
          </p>
        )}
      </section>
      {!own && <ReportButton type="PAGE" id={page.id} />}
    </div>
  );
}
