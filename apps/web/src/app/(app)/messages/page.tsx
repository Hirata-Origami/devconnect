import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { button, card, title } from "@/components/ui";
import { timeAgo } from "@/lib/time";
import { listConversations } from "@/server/chat/service";
import { requireProfile } from "@/server/session";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage() {
  const { profile } = await requireProfile();
  const conversations = await listConversations(profile);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className={title}>Messages</h1>
        <Link href="/messages/new" className={button.secondary}>
          New message
        </Link>
      </div>
      <section className={card} aria-label="Conversations">
        {conversations.length > 0 ? (
          <ul className="divide-line divide-y">
            {conversations.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/messages/${c.id}`}
                  className="hover:bg-canvas rounded-control flex items-center gap-4 p-3"
                >
                  <Avatar
                    person={
                      c.kind === "DIRECT" && c.others[0] ? c.others[0] : { displayName: c.title }
                    }
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-semibold">{c.title}</span>
                      <span className="text-ink-quiet flex-none text-sm">{timeAgo(c.at)}</span>
                    </span>
                    <span
                      className={`block truncate text-sm ${c.unread ? "font-semibold" : "text-ink-quiet"}`}
                    >
                      {c.preview}
                    </span>
                  </span>
                  {c.unread && (
                    <span className="bg-seat size-3 flex-none rounded-full">
                      <span className="sr-only">Unread</span>
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-quiet leading-relaxed">
            No conversations yet. Messages open once you&apos;re connected or on a team together.
          </p>
        )}
      </section>
    </div>
  );
}
