/** The parts of a GitHub installation we check before trusting it. */
export interface InstallationAccount {
  id: number;
  account: { id: number; type?: string } | null;
}

export type OwnershipResult =
  { ok: true } | { ok: false; reason: "not_linked" | "organization" | "other_account" };

/**
 * An installation id can arrive from anyone (a query string, a forged link), so it is
 * only bound to a profile when GitHub says the installation belongs to that profile's
 * verified GitHub account. Organization installs wait until we can check membership.
 */
export function checkInstallationOwner(
  installation: InstallationAccount,
  githubUserId: bigint | number | null | undefined,
): OwnershipResult {
  if (githubUserId === null || githubUserId === undefined)
    return { ok: false, reason: "not_linked" };
  const account = installation.account;
  if (!account) return { ok: false, reason: "other_account" };
  if (account.type && account.type !== "User") return { ok: false, reason: "organization" };
  if (BigInt(account.id) !== BigInt(githubUserId)) return { ok: false, reason: "other_account" };
  return { ok: true };
}
