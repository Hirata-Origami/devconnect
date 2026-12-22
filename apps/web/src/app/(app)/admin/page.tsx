import { getDb } from "@devconnect/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit, TextField } from "@/components/action-form";
import { card } from "@/components/ui";
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons";
import { timeAgo } from "@/lib/time";
import { loadTarget } from "@/server/moderation/service";
import { isStaff, requireProfile } from "@/server/session";
import { decideReport } from "./actions";

export default async function ReportsPage() {
  const { profile } = await requireProfile();
  if (!isStaff(profile)) notFound();
  const reports = await getDb().report.findMany({
    where: { status: "OPEN" },
    orderBy: { createdAt: "asc" },
    take: 25,
    include: {
      reporter: { select: { handle: true } },
      subject: {
        select: {
          handle: true,
          displayName: true,
          ageBand: true,
          _count: { select: { reportsAbout: true } },
        },
      },
    },
  });
  // Anything that may endanger a minor comes first.
  reports.sort((a, b) => Number(b.reason === "minor_safety") - Number(a.reason === "minor_safety"));
  const targets = await Promise.all(reports.map((r) => loadTarget(r.targetType, r.targetId)));

  if (reports.length === 0) return <p className={card}>No open reports.</p>;
  return (
    <ul className="flex flex-col gap-6">
      {reports.map((r, i) => {
        const target = targets[i];
        return (
          <li key={r.id} className={`${card} flex flex-col gap-4`}>
            <div>
              <h2 className="font-semibold">
                {REPORT_REASONS[r.reason as ReportReason] ?? r.reason}: {r.targetType.toLowerCase()}{" "}
                by{" "}
                <Link href={`/u/${r.subject.handle}`} className="underline underline-offset-4">
                  {r.subject.displayName}
                </Link>
                {r.subject.ageBand === "TEEN" && " (under 18)"}
              </h2>
              <p className="text-ink-quiet text-sm">
                {r.source === "AI"
                  ? "Flagged by the AI check"
                  : `Reported by @${r.reporter?.handle ?? "a deleted account"}`}{" "}
                {timeAgo(r.createdAt)}.{" "}
                {r.subject._count.reportsAbout === 1
                  ? "The first report about this person."
                  : `${r.subject._count.reportsAbout} reports about this person in total.`}
              </p>
            </div>
            <blockquote className="border-line-strong max-h-60 overflow-auto border-l-4 pl-4 leading-relaxed break-words whitespace-pre-wrap">
              {r.snapshot}
            </blockquote>
            {r.detail && <p className="text-sm leading-relaxed">Note: {r.detail}</p>}
            <p className="text-ink-quiet text-sm">
              {!target
                ? "The content has since been deleted."
                : target.hidden
                  ? "It's hidden right now."
                  : "It's visible right now."}{" "}
              {target?.href && (
                <Link href={target.href} className="font-semibold underline underline-offset-4">
                  Open it
                </Link>
              )}
            </p>
            <ActionForm action={decideReport} hidden={{ reportId: r.id }} quiet>
              <TextField name="note" label="Note for the log (optional)" maxLength={500} />
              <div className="flex flex-wrap gap-2">
                {target?.hidden ? (
                  <Submit name="decision" value="restore" tone="smallSecondary">
                    Restore it
                  </Submit>
                ) : (
                  <Submit name="decision" value="dismiss" tone="smallSecondary">
                    Leave it up
                  </Submit>
                )}
                <Submit name="decision" value="hide" tone="smallSecondary">
                  Remove it
                </Submit>
                <Submit name="decision" value="warn" tone="smallSecondary">
                  Remove and warn
                </Submit>
                <Submit name="decision" value="suspend" tone="danger">
                  Remove and suspend 7 days
                </Submit>
                <Submit
                  name="decision"
                  value="ban"
                  tone="danger"
                  confirm={`Remove it and ban ${r.subject.displayName}?`}
                >
                  Remove and ban
                </Submit>
              </div>
            </ActionForm>
          </li>
        );
      })}
    </ul>
  );
}
