import { getDb } from "@devconnect/db";
import { notFound } from "next/navigation";
import { card } from "@/components/ui";
import { timeAgo } from "@/lib/time";
import { isStaff, requireProfile } from "@/server/session";

const DID: Record<string, string> = {
  "ai.hide": "hid",
  "ai.flag": "flagged",
  "report.dismiss": "left up",
  "report.restore": "restored",
  "report.hide": "removed",
  "report.warn": "removed, with a warning,",
  "report.suspend": "removed and suspended for",
  "report.ban": "removed and banned for",
  "account.suspend": "suspended",
  "account.ban": "banned",
  "account.reinstate": "reinstated",
  "role.moderator": "made a moderator of",
  "role.member": "removed as moderator",
};

export default async function LogPage() {
  const { profile } = await requireProfile();
  if (!isStaff(profile)) notFound();
  const entries = await getDb().auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { actor: { select: { handle: true } }, subject: { select: { handle: true } } },
  });
  return (
    <section className={card} aria-label="Log">
      {entries.length === 0 && <p className="text-ink-quiet">Nothing has happened yet.</p>}
      <ul className="divide-line divide-y">
        {entries.map((e) => (
          <li key={e.id} className="py-3 first:pt-0 last:pb-0">
            <p>
              <span className="font-semibold">
                {e.actor
                  ? `@${e.actor.handle}`
                  : e.action.startsWith("ai.")
                    ? "The AI check"
                    : "A deleted account"}
              </span>{" "}
              {DID[e.action] ?? e.action} {e.targetType && `a ${e.targetType.toLowerCase()} by `}
              {e.subject ? `@${e.subject.handle}` : "a deleted account"}
              <span className="text-ink-quiet text-sm"> {timeAgo(e.createdAt)}</span>
            </p>
            {e.note && <p className="text-ink-quiet text-sm">{e.note}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
