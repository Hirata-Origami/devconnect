import { generateText, type LanguageModel } from "ai";
import { linkKey, parseChain, type ChainLink } from "./chain";
import { MemoryCooldownStore, type CooldownStore } from "./cooldown";
import { AllModelsUnavailableError, classifyFailure, type Attempt } from "./errors";
import { createLanguageModel, PROVIDER_KEY_ENV, type ProviderId } from "./providers";

/** Named workloads. Each maps to its own fallback chain so cheap tasks never burn the best quota. */
export type AiTask = "fast" | "smart";

export interface AiRouterOptions {
  /** Usually `process.env`. Passed in so the router is testable and never reads globals itself. */
  env: Record<string, string | undefined>;
  chains?: Partial<Record<AiTask, ChainLink[]>>;
  cooldowns?: CooldownStore;
  /** Used when a 429 comes without Retry-After. */
  rateLimitCooldownMs?: number;
  /** Short pause for a model after a transient failure, so a flapping provider is skipped briefly. */
  transientCooldownMs?: number;
  /** Builds the model object; overridable in tests. */
  modelFactory?: (provider: ProviderId, model: string, apiKey: string) => LanguageModel;
  onAttempt?: (task: AiTask, attempt: Attempt) => void;
}

export interface ModelContext {
  model: LanguageModel;
  /** `provider:model`, for logging and for storing alongside generated data. */
  modelKey: string;
}

export function chainsFromEnv(
  env: Record<string, string | undefined>,
): Record<AiTask, ChainLink[]> {
  return {
    fast: parseChain(env.LLM_CHAIN_FAST),
    smart: parseChain(env.LLM_CHAIN_SMART ?? env.LLM_CHAIN_FAST),
  };
}

export function createAiRouter(options: AiRouterOptions) {
  const chains = { ...chainsFromEnv(options.env), ...options.chains };
  const cooldowns = options.cooldowns ?? new MemoryCooldownStore();
  const rateLimitCooldownMs = options.rateLimitCooldownMs ?? 60_000;
  const transientCooldownMs = options.transientCooldownMs ?? 10_000;
  const modelFactory = options.modelFactory ?? createLanguageModel;

  function apiKeyFor(provider: ProviderId): string | undefined {
    const value = options.env[PROVIDER_KEY_ENV[provider]];
    return value && value.trim() !== "" ? value : undefined;
  }

  /**
   * Runs `fn` with the first usable model of the task's chain. On rate limits or
   * transient failures it moves to the next model; on a fatal error it rethrows.
   */
  async function run<T>(task: AiTask, fn: (ctx: ModelContext) => Promise<T>): Promise<T> {
    const attempts: Attempt[] = [];
    const record = (attempt: Attempt) => {
      attempts.push(attempt);
      options.onAttempt?.(task, attempt);
    };

    for (const link of chains[task]) {
      const key = linkKey(link);
      const apiKey = apiKeyFor(link.provider);
      if (!apiKey) {
        record({ model: key, outcome: "skipped_no_key" });
        continue;
      }
      if (await cooldowns.isCoolingDown(key)) {
        record({ model: key, outcome: "skipped_cooldown" });
        continue;
      }

      try {
        return await fn({ model: modelFactory(link.provider, link.model, apiKey), modelKey: key });
      } catch (error) {
        const failure = classifyFailure(error);
        const message = error instanceof Error ? error.message : String(error);
        record({ model: key, outcome: failure.kind, message });
        if (failure.kind === "fatal") throw error;
        await cooldowns.coolDown(
          key,
          failure.kind === "rate_limited"
            ? (failure.retryAfterMs ?? rateLimitCooldownMs)
            : transientCooldownMs,
        );
      }
    }

    throw new AllModelsUnavailableError(task, attempts);
  }

  /** Convenience wrapper around the AI SDK's `generateText` with fallback. */
  function text(
    task: AiTask,
    args: Omit<Parameters<typeof generateText>[0], "model" | "maxRetries">,
  ) {
    return run(task, async ({ model, modelKey }) => {
      // Retries are ours to manage: falling through to another model beats retrying an exhausted one.
      const result = await generateText({ ...args, model, maxRetries: 0 } as Parameters<
        typeof generateText
      >[0]);
      return { result, modelKey };
    });
  }

  /** Which tasks have at least one model with a key. Feeds the startup feature report. */
  function availability(): Record<AiTask, boolean> {
    return {
      fast: chains.fast.some((l) => apiKeyFor(l.provider)),
      smart: chains.smart.some((l) => apiKeyFor(l.provider)),
    };
  }

  return { run, text, availability };
}

export type AiRouter = ReturnType<typeof createAiRouter>;
