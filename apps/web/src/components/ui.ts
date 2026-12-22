/** Shared class names for the "Open seats" design system. Components stay plain HTML elements. */

const base =
  "inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const large = `${base} min-h-12 px-5 text-base`;
const small = `${base} min-h-11 px-4 text-sm`;

export const button = {
  primary: `${large} bg-primary text-on-primary hover:opacity-90`,
  secondary: `${large} border border-line-strong bg-surface text-ink hover:bg-canvas`,
  seat: `${large} bg-seat text-on-seat hover:brightness-95`,
  smallPrimary: `${small} bg-primary text-on-primary hover:opacity-90`,
  smallSecondary: `${small} border border-line-strong bg-surface text-ink hover:bg-canvas`,
  smallSeat: `${small} bg-seat text-on-seat hover:brightness-95`,
  quiet: `${base} min-h-11 px-2 text-sm text-ink-quiet hover:text-ink`,
  danger: `${small} bg-danger-soft text-danger hover:opacity-80`,
};

export const field = {
  label: "text-sm font-semibold",
  input:
    "min-h-12 w-full rounded-control border border-line-strong bg-surface px-4 text-base text-ink placeholder:text-ink-quiet/70",
  hint: "text-sm text-ink-quiet",
  error: "text-sm font-medium text-danger",
};

export const card = "rounded-card bg-surface p-6 shadow-[0_1px_0_var(--line-strong)] sm:p-8";
export const chip = "rounded-chip bg-canvas px-3 py-1 text-sm";
export const title = "font-display text-title font-extrabold text-balance";
export const heading = "text-heading font-semibold";
