/** Shared class names for the "Open seats" design system. Components stay plain HTML elements. */

const base =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-5 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

export const button = {
  primary: `${base} bg-primary text-on-primary hover:opacity-90`,
  secondary: `${base} border border-line-strong bg-surface text-ink hover:bg-canvas`,
  seat: `${base} bg-seat text-on-seat hover:brightness-95`,
};

export const field = {
  label: "text-sm font-semibold",
  input:
    "min-h-12 w-full rounded-control border border-line-strong bg-surface px-4 text-base text-ink placeholder:text-ink-quiet/70",
  hint: "text-sm text-ink-quiet",
  error: "text-sm font-medium text-danger",
};

export const card = "rounded-card bg-surface p-6 shadow-[0_1px_0_var(--line-strong)] sm:p-8";
