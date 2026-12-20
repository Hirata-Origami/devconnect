import { APICallError } from "ai";

export type FailureKind =
  /** Rate limit or quota exhausted: cool the model down and try the next one. */
  | "rate_limited"
  /** Temporary provider failure (5xx, timeout, network): try the next one. */
  | "transient"
  /**
   * This link is set up wrong (invalid key, retired or unknown model, no access):
   * skip it for a long time and log loudly. Free model IDs churn, so one bad link
   * must not take the whole chain down.
   */
  | "misconfigured"
  /** Our request itself is wrong (malformed input): stop, retrying elsewhere hides a bug. */
  | "fatal";

export interface ClassifiedFailure {
  kind: FailureKind;
  /** Cooldown suggested by the provider's Retry-After header, in ms. */
  retryAfterMs?: number;
}

const QUOTA_PATTERN = /quota|rate.?limit|resource.?exhausted|too many requests/i;
/** 400 bodies that point at the key or model, not at our input (e.g. Gemini's API_KEY_INVALID). */
const CONFIG_PATTERN =
  /api[ _-]?key|unauthori[sz]ed|permission|model.{0,40}(not (found|exist|supported|available)|decommission|deprecat|retired)|(invalid|unknown|unsupported) model|no endpoints found/i;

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
    const text = `${error.message}\n${error.responseBody ?? ""}`;
    // Some providers report an exhausted free quota as 400, 402 or 403 instead of 429.
    if (status === 429 || QUOTA_PATTERN.test(text)) {
      return { kind: "rate_limited", retryAfterMs };
    }
    if (status === undefined || status >= 500 || status === 408 || error.isRetryable) {
      return { kind: "transient" };
    }
    if (
      status === 401 ||
      status === 402 ||
      status === 403 ||
      status === 404 ||
      CONFIG_PATTERN.test(text)
    ) {
      return { kind: "misconfigured" };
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
