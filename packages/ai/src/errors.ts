import { APICallError } from "ai";

export type FailureKind =
  /** Rate limit or quota exhausted: cool the model down and try the next one. */
  | "rate_limited"
  /** Temporary provider failure (5xx, timeout, network): try the next one. */
  | "transient"
  /** Our request is wrong (bad input, auth, unsupported option): stop, retrying elsewhere hides a bug. */
  | "fatal";

export interface ClassifiedFailure {
  kind: FailureKind;
  /** Cooldown suggested by the provider's Retry-After header, in ms. */
  retryAfterMs?: number;
}

const QUOTA_PATTERN = /quota|rate.?limit|resource.?exhausted|too many requests/i;

function readRetryAfter(headers: Record<string, string> | undefined): number | undefined {
  const value = headers?.["retry-after"] ?? headers?.["Retry-After"];
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

export function classifyFailure(error: unknown): ClassifiedFailure {
  if (APICallError.isInstance(error)) {
    const status = error.statusCode;
    const retryAfterMs = readRetryAfter(error.responseHeaders);
    if (status === 429 || QUOTA_PATTERN.test(error.message)) {
      return { kind: "rate_limited", retryAfterMs };
    }
    // Some providers send 402/403 when a free quota is used up.
    if ((status === 402 || status === 403) && QUOTA_PATTERN.test(error.responseBody ?? "")) {
      return { kind: "rate_limited", retryAfterMs };
    }
    if (status === undefined || status >= 500 || status === 408 || error.isRetryable) {
      return { kind: "transient" };
    }
    return { kind: "fatal" };
  }
  if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
    return { kind: "transient" };
  }
  if (error instanceof TypeError) {
    // fetch() network failures surface as TypeError.
    return { kind: "transient" };
  }
  return { kind: "fatal" };
}

export interface Attempt {
  model: string;
  outcome: "skipped_no_key" | "skipped_cooldown" | FailureKind;
  message?: string;
}

export class AllModelsUnavailableError extends Error {
  override readonly name = "AllModelsUnavailableError";
  constructor(
    readonly task: string,
    readonly attempts: Attempt[],
  ) {
    super(
      `No model could serve task "${task}". Attempts: ${
        attempts.map((a) => `${a.model}=${a.outcome}`).join(", ") || "none configured"
      }`,
    );
  }
}
