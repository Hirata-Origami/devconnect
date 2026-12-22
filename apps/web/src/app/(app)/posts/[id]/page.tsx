import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton, ActionForm, Submit, TextArea } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { PostItem } from "@/components/post-list";
import { Prose } from "@/components/prose";
import { ReportButton } from "@/components/report-button";
import { card, heading } from "@/components/ui";
import { timeAgo } from "@/lib/time";
import { getPost } from "@/server/feed/service";
import { requireProfile } from "@/server/session";
import { addComment, deleteComment } from "../../actions";

export const metadata: Metadata = { title: "Post" };

export default async function PostPage({ params }: PageProps<"/posts/[id]">) {
  const { profile } = await requireProfile();
  const id = z.uuid().safeParse((await params).id);
  const post = id.success ? await getPost(profile, id.data) : null;
  if (!post) notFound();
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className="sr-only">Post by {post.page?.name ?? post.author.displayName}</h1>
      <section className={card}>
        <PostItem post={post} me={profile.id} full />
      </section>
      <section className={`${card} flex flex-col gap-6`} aria-labelledby="comments">
        <h2 id="comments" className={heading}>
          Comments
        </h2>
        {post.comments.length > 0 && (
          <ul className="flex flex-col gap-5">
            {post.comments.map((c) => (
              <li key={c.id} className="flex gap-3">
                <Avatar person={c.author} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <Link href={`/u/${c.author.handle}`} className="font-semibold hover:underline">
                      {c.author.displayName}
                    </Link>{" "}
                    <span className="text-ink-quiet">{timeAgo(c.createdAt)}</span>
                  </p>
                  <Prose text={c.body} />
                  {c.authorId === profile.id || post.authorId === profile.id ? (
                    <ActionButton
                      action={deleteComment}
                      hidden={{ commentId: c.id }}
                      tone="quiet"
                      className="-ml-2"
                      confirm="Delete this comment?"
                    >
                      Delete
                    </ActionButton>
                  ) : null}
                  {c.authorId !== profile.id && <ReportButton type="COMMENT" id={c.id} />}
                </div>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={addComment} hidden={{ postId: post.id }} resetOnSuccess quiet>
          <TextArea name="body" label="Your comment" rows={3} maxLength={1500} />
          <Submit className="self-start">Comment</Submit>
        </ActionForm>
      </section>
    </div>
  );
}
