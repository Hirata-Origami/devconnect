import { getDb } from "@devconnect/db";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { SeatRing } from "@/components/seats";
import { card, title } from "@/components/ui";
import { timeAgo } from "@/lib/time";
import { requireProfile } from "@/server/session";
import { MarkSeen } from "./mark-seen";

export const metadata: Metadata = { title: "Notices" };

export default async function NotificationsPage() {
  const { profile } = await requireProfile();
  const notices = await getDb().notification.findMany({
    where: { recipientId: profile.id },
    orderBy: { createdAt: "desc" },
    take: 60,
    include: { actor: { select: { displayName: true, avatarUrl: true } } },
  });
  const newest = notices.find((n) => !n.readAt);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className={title}>Notices</h1>
      {newest && <MarkSeen until={newest.createdAt.toISOString()} />}
      <section className={card} aria-label="Notices">
        {notices.length > 0 ? (
          <ul className="divide-line divide-y">
            {notices.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.href}
                  className="hover:bg-canvas rounded-control flex items-center gap-4 p-3"
                >
                  {n.actor ? <Avatar person={n.actor} size="sm" /> : <SeatRing size="sm" />}
                  <span className="min-w-0 flex-1 leading-snug">
                    {n.actor && <span className="font-semibold">{n.actor.displayName} </span>}
                    {n.text}
                    <span className="text-ink-quiet block text-sm">{timeAgo(n.createdAt)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-quiet leading-relaxed">
            Nothing yet. Requests, invites and answers from teams land here.
          </p>
        )}
      </section>
    </div>
  );
}
