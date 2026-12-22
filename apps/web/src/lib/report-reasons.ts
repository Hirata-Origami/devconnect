export const REPORT_REASONS = {
  harassment: "Harassment or bullying",
  hate: "Hate or slurs",
  sexual: "Sexual content",
  minor_safety: "Puts a minor at risk",
  violence: "Threats or violence",
  scam: "Scam or spam",
  impersonation: "Pretending to be someone else",
  other: "Something else",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;
