/** What to do when a GitHub API call fails. Pure, so every case is unit-tested. */
export type GitHubFailure =
  /** The installation is gone or suspended: retrying can't help. */
  | { kind: "revoked" }
  /** Rate limited: retry once the limit resets. */
  | { kind: "rate_limited"; retryAt: Date }
  /** This one repo vanished or is blocked mid-run: leave it out and carry on. */
  | { kind: "skip_repo" }
  /** Anything else (5xx, network): let the job's retries handle it. */
  | { kind: "retry" };

/** "auth" and "list" use the installation itself; "repo" reads one repository. */
export type GitHubPhase = "auth" | "list" | "repo";

interface ErrorLike {
  status?: unknown;
  response?: { headers?: Record<string, string | number | undefined> };
}

const header = (e: ErrorLike, name: string) => {
  const v = e.response?.headers?.[name];
  return v === undefined ? undefined : String(v);
};

export function classifyGitHubError(
  error: unknown,
  phase: GitHubPhase,
  now: Date = new Date(),
): GitHubFailure {
  if (typeof error !== "object" || error === null) return { kind: "retry" };
  const e = error as ErrorLike;
  const status = Number(e.status);

  if (status === 403 || status === 429) {
    const retryAfter = header(e, "retry-after");
    if (retryAfter && /^\d+$/.test(retryAfter)) {
      return { kind: "rate_limited", retryAt: new Date(now.getTime() + Number(retryAfter) * 1000) };
    }
    if (header(e, "x-ratelimit-remaining") === "0") {
      const reset = Number(header(e, "x-ratelimit-reset"));
      const retryAt =
        Number.isFinite(reset) && reset > 0
          ? new Date(reset * 1000)
          : new Date(now.getTime() + 60_000);
      return { kind: "rate_limited", retryAt };
    }
    if (status === 429) return { kind: "rate_limited", retryAt: new Date(now.getTime() + 60_000) };
  }

  if (status === 401) return { kind: "revoked" };
  if (phase === "repo" && [403, 404, 409, 451].includes(status)) return { kind: "skip_repo" };
  if (status === 403 || status === 404) return { kind: "revoked" };
  return { kind: "retry" };
}
