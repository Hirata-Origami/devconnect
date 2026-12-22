import type { TargetType } from "@devconnect/db";
import { reportContent } from "@/app/(app)/actions";
import { REPORT_REASONS } from "@/lib/report-reasons";
import { ActionForm, SelectField, Submit, TextField } from "./action-form";

export function ReportButton({ type, id }: { type: TargetType; id: string }) {
  return (
    <details className="w-full max-w-sm">
      <summary className="text-ink-quiet hover:text-ink inline-flex min-h-11 cursor-pointer list-none items-center text-sm font-semibold">
        Report
      </summary>
      <ActionForm
        action={reportContent}
        hidden={{ type, id }}
        className="bg-surface border-line rounded-control mt-1 flex flex-col gap-4 border p-4"
      >
        <SelectField name="reason" label="What's wrong?" options={REPORT_REASONS} />
        <TextField name="detail" label="Anything else? (optional)" maxLength={500} />
        <Submit tone="smallSecondary">Send report</Submit>
      </ActionForm>
    </details>
  );
}
