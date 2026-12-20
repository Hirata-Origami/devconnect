import { APICallError, type LanguageModel } from "ai";
import { describe, expect, it, vi } from "vitest";
import { parseChain } from "./chain";
import { MemoryCooldownStore } from "./cooldown";
import { AllModelsUnavailableError } from "./errors";
import { createAiRouter } from "./router";

function apiError(
  statusCode: number,
  extra: Partial<{ headers: Record<string, string>; message: string }> = {},
) {
  return new APICallError({
    message: extra.message ?? `HTTP ${statusCode}`,
    url: "https://example.test",
    requestBodyValues: {},
    statusCode,
    responseHeaders: extra.headers,
  });
}

const fakeModel = (provider: string, model: string) =>
  ({ provider, modelId: model }) as unknown as LanguageModel;

const env = {
  GOOGLE_GENERATIVE_AI_API_KEY: "g",
  GROQ_API_KEY: "q",
  LLM_CHAIN_FAST: "google:flash,groq:oss,openrouter:free-model:free",
};

describe("parseChain", () => {
  it("keeps colons and slashes inside model ids", () => {
    expect(parseChain("openrouter:meta/llama:free, groq:openai/gpt-oss-120b")).toEqual([
      { provider: "openrouter", model: "meta/llama:free" },
      { provider: "groq", model: "openai/gpt-oss-120b" },
    ]);
  });

  it("rejects unknown providers and malformed entries", () => {
    expect(() => parseChain("acme:model")).toThrow(/Unknown LLM provider/);
    expect(() => parseChain("google")).toThrow(/Expected "provider:model"/);
    expect(() => parseChain("google:")).toThrow(/Expected "provider:model"/);
  });

  it("returns an empty chain for empty input", () => {
    expect(parseChain(undefined)).toEqual([]);
    expect(parseChain(" , ")).toEqual([]);
  });
});

describe("createAiRouter.run", () => {
  it("uses the first model with a key", async () => {
    const router = createAiRouter({ env, modelFactory: fakeModel });
    const used = await router.run("fast", async ({ modelKey }) => modelKey);
    expect(used).toBe("google:flash");
  });

  it("falls back on 429 and cools the limited model down", async () => {
    let now = 0;
    const cooldowns = new MemoryCooldownStore(() => now);
    const router = createAiRouter({
      env,
      modelFactory: fakeModel,
      cooldowns,
      rateLimitCooldownMs: 1000,
    });
    const fn = vi.fn(async ({ modelKey }: { modelKey: string }) => {
      if (modelKey === "google:flash") throw apiError(429);
      return modelKey;
    });

    expect(await router.run("fast", fn)).toBe("groq:oss");
    // Second call skips google without calling it.
    fn.mockClear();
    expect(await router.run("fast", fn)).toBe("groq:oss");
    expect(fn).toHaveBeenCalledTimes(1);
    // After the cooldown google is tried again.
    now = 1001;
    fn.mockClear();
    await router.run("fast", fn);
    expect(fn.mock.calls[0]?.[0].modelKey).toBe("google:flash");
  });

  it("honours Retry-After", async () => {
    let now = 0;
    const cooldowns = new MemoryCooldownStore(() => now);
    const router = createAiRouter({
      env,
      modelFactory: fakeModel,
      cooldowns,
      rateLimitCooldownMs: 1000,
    });
    await router.run("fast", async ({ modelKey }) => {
      if (modelKey === "google:flash") throw apiError(429, { headers: { "retry-after": "30" } });
      return modelKey;
    });
    now = 29_000;
    expect(await cooldowns.isCoolingDown("google:flash")).toBe(true);
    now = 30_001;
    expect(await cooldowns.isCoolingDown("google:flash")).toBe(false);
  });

  it("treats quota messages on non-429 statuses as rate limits", async () => {
    const router = createAiRouter({ env, modelFactory: fakeModel });
    const used = await router.run("fast", async ({ modelKey }) => {
      if (modelKey === "google:flash")
        throw apiError(400, { message: "Quota exceeded for metric" });
      return modelKey;
    });
    expect(used).toBe("groq:oss");
  });

  it("falls back on 5xx", async () => {
    const router = createAiRouter({ env, modelFactory: fakeModel });
    const used = await router.run("fast", async ({ modelKey }) => {
      if (modelKey === "google:flash") throw apiError(503);
      return modelKey;
    });
    expect(used).toBe("groq:oss");
  });

  it("rethrows fatal errors instead of hiding them", async () => {
    const router = createAiRouter({ env, modelFactory: fakeModel });
    const fn = vi.fn(async () => {
      throw apiError(400);
    });
    await expect(router.run("fast", fn)).rejects.toBeInstanceOf(APICallError);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("reports every attempt when all models are unavailable", async () => {
    const router = createAiRouter({ env, modelFactory: fakeModel });
    const error = await router
      .run("fast", async () => {
        throw apiError(429);
      })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AllModelsUnavailableError);
    expect((error as AllModelsUnavailableError).attempts.map((a) => a.outcome)).toEqual([
      "rate_limited",
      "rate_limited",
      "skipped_no_key",
    ]);
  });

  it("smart chain defaults to the fast chain", () => {
    const router = createAiRouter({ env, modelFactory: fakeModel });
    expect(router.availability()).toEqual({ fast: true, smart: true });
  });

  it("reports no availability without keys", () => {
    const router = createAiRouter({
      env: { LLM_CHAIN_FAST: env.LLM_CHAIN_FAST },
      modelFactory: fakeModel,
    });
    expect(router.availability()).toEqual({ fast: false, smart: false });
  });
});
