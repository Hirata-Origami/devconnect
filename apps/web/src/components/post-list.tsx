import Link from "next/link";
import { deletePost, setCheer } from "@/app/(app)/actions";
import { timeAgo } from "@/lib/time";
import type { FeedPost } from "@/server/feed/service";
import { ActionButton } from "./action-form";
import { Avatar } from "./avatar";
import { Prose } from "./prose";
import { ReportButton } from "./report-button";

export function PostItem({
  post,
  me,
  full = false,
}: {
  post: FeedPost;
  me: string;
  full?: boolean;
}) {
  const cheered = post.cheers.length > 0;
  const { cheers, comments } = post._count;
  return (
    <article className="flex gap-4">
      <Avatar person={post.page ? { displayName: post.page.name } : post.author} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="leading-snug">
          {post.page ? (
            <Link href={`/pages/${post.page.slug}`} className="font-semibold hover:underline">
              {post.page.name}
            </Link>
          ) : (
            <Link href={`/u/${post.author.handle}`} className="font-semibold hover:underline">
              {post.author.displayName}
            </Link>
          )}
          {post.project && (
            <>
              {" on "}
              <Link
                href={`/projects/${post.project.slug}`}
                className="font-semibold hover:underline"
              >
                {post.project.title}
              </Link>
            </>
          )}
          <Link href={`/posts/${post.id}`} className="text-ink-quiet block text-sm hover:underline">
            {timeAgo(post.createdAt)}
          </Link>
        </p>
        <Prose text={post.body} className={full ? "" : "line-clamp-[12]"} />
        <div className="flex flex-wrap items-center gap-x-4">
          <ActionButton
            action={setCheer}
            hidden={{ postId: post.id, on: cheered ? "no" : "yes" }}
            tone="quiet"
            className={cheered ? "text-on-joined-soft! -ml-2" : "-ml-2"}
          >
            {cheered ? "Cheered" : "Cheer"}
            {cheers > 0 && ` (${cheers})`}
          </ActionButton>
          {!full && (
            <Link
              href={`/posts/${post.id}`}
              className="text-ink-quiet hover:text-ink inline-flex min-h-11 items-center text-sm font-semibold"
            >
              {comments > 0 ? `${comments} ${comments === 1 ? "comment" : "comments"}` : "Comment"}
            </Link>
          )}
          {post.authorId === me ? (
            <ActionButton
              action={deletePost}
              hidden={{ postId: post.id, ...(full ? { leave: "1" } : {}) }}
              tone="quiet"
              confirm="Delete this post and its comments?"
            >
              Delete
            </ActionButton>
          ) : (
            full && <ReportButton type="POST" id={post.id} />
          )}
        </div>
      </div>
    </article>
  );
}

export function PostList({ posts, me }: { posts: FeedPost[]; me: string }) {
  return (
    <ul className="divide-line divide-y">
      {posts.map((p) => (
        <li key={p.id} className="py-5 first:pt-0 last:pb-0">
          <PostItem post={p} me={me} />
        </li>
      ))}
    </ul>
  );
}
