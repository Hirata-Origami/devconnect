/** A failure the person can understand and act on. Its message is shown to them as is. */
export class ActionError extends Error {
  override readonly name = "ActionError";
}

/** Throws the reason when a policy says no. */
export function assertAllowed(verdict: { ok: true } | { ok: false; reason: string }): void {
  if (!verdict.ok) throw new ActionError(verdict.reason);
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
