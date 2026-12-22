import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/action-form";
import { title } from "@/components/ui";
import { listMessages, requireConversation } from "@/server/chat/service";
import { ActionError } from "@/server/errors";
import { canMessage } from "@/server/people/policy";
import { relationBetween } from "@/server/people/relations";
import { requireProfile } from "@/server/session";
import { leaveGroup } from "../actions";
import { Thread } from "./thread";

export const metadata: Metadata = { title: "Conversation" };

export default async function ConversationPage({
  params,
  searchParams,
}: PageProps<"/messages/[id]">) {
  const { profile } = await requireProfile();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const before = z.coerce
    .date()
    .optional()
    .catch(undefined)
    .parse((await searchParams).before);
  const conversation = await requireConversation(profile, id.data).catch((e: unknown) => {
    if (e instanceof ActionError) notFound();
    throw e;
  });
  const { messages, hasMore } = await listMessages(profile, conversation.id, before);
  const others = conversation.members
    .filter((m) => m.profileId !== profile.id)
    .map((m) => m.profile);
  const other = others[0];
  let closed: string | null = null;
  if (conversation.kind === "DIRECT") {
    const verdict = other
      ? canMessage(profile, other, await relationBetween(profile.id, other.id))
      : ({ ok: false, reason: "This person isn't available." } as const);
    if (!verdict.ok) closed = verdict.reason;
  }
  const heading =
    conversation.project?.title ?? conversation.title ?? other?.displayName ?? "Someone who left";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href="/messages" className="text-ink-quiet text-sm font-semibold hover:underline">
            Messages
          </Link>
          <h1 className={`${title} break-words`}>
            {conversation.kind === "DIRECT" && other ? (
              <Link href={`/u/${other.handle}`} className="hover:underline">
                {heading}
              </Link>
            ) : (
              heading
            )}
          </h1>
          {conversation.kind !== "DIRECT" && (
            <p className="text-ink-quiet text-sm">
              {["You", ...others.map((o) => o.displayName)].join(", ")}
            </p>
          )}
        </div>
        {conversation.project && (
          <Link
            href={`/projects/${conversation.project.slug}/team`}
            className="min-h-11 content-center text-sm font-semibold underline underline-offset-4"
          >
            Team space
          </Link>
        )}
        {conversation.kind === "GROUP" && (
          <ActionButton
            action={leaveGroup}
            hidden={{ conversationId: conversation.id }}
            tone="quiet"
            confirm="Leave this group?"
          >
            Leave group
          </ActionButton>
        )}
      </header>
      <Thread
        key={before?.toISOString() ?? "latest"}
        conversationId={conversation.id}
        me={profile.id}
        people={conversation.members.map((m) => ({ id: m.profileId, name: m.profile.displayName }))}
        group={conversation.kind !== "DIRECT"}
        messages={messages}
        earlier={
          hasMore && messages[0]
            ? `/messages/${conversation.id}?before=${encodeURIComponent(messages[0].at)}`
            : null
        }
        latest={!before}
        closed={closed}
      />
    </div>
  );
}
