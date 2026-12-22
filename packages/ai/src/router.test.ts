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

  it("moves on when a model hangs", async () => {
    const router = createAiRouter({ env, modelFactory: fakeModel, callTimeoutMs: 20 });
    const used = await router.run("fast", ({ modelKey }) =>
      modelKey === "google:flash" ? new Promise<string>(() => {}) : Promise.resolve(modelKey),
    );
    expect(used).toBe("groq:oss");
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

  it.each([
    [
      "an invalid key (Gemini answers 400 API_KEY_INVALID)",
      apiError(400, { message: "API key not valid. Please pass a valid API key." }),
    ],
    ["a 401", apiError(401)],
    ["a retired model (404)", apiError(404, { message: "models/old-flash is not found" })],
    ["an unknown model on 400", apiError(400, { message: "The model `x` does not exist" })],
  ])("skips a misconfigured link on %s and cools it down for long", async (_label, failure) => {
    let now = 0;
    const cooldowns = new MemoryCooldownStore(() => now);
    const router = createAiRouter({
      env,
      modelFactory: fakeModel,
      cooldowns,
      misconfiguredCooldownMs: 60_000,
    });
    const used = await router.run("fast", async ({ modelKey }) => {
      if (modelKey === "google:flash") throw failure;
      return modelKey;
    });
    expect(used).toBe("groq:oss");
    now = 59_000;
    expect(await cooldowns.isCoolingDown("google:flash")).toBe(true);
  });

  it("rethrows fatal errors instead of hiding them", async () => {
    const router = createAiRouter({ env, modelFactory: fakeModel });
    const fn = vi.fn(async () => {
      throw apiError(400, { message: "Invalid JSON payload: unexpected field 'foo'" });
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

  it("smart chain defaults to the fast chain, private never falls back", () => {
    const router = createAiRouter({ env, modelFactory: fakeModel });
    expect(router.availability()).toEqual({ fast: true, smart: true, private: false });
  });

  it("refuses private work when no private-safe chain is configured", async () => {
    const router = createAiRouter({ env, modelFactory: fakeModel });
    const fn = vi.fn(async () => "never");
    await expect(router.run("private", fn)).rejects.toBeInstanceOf(AllModelsUnavailableError);
    expect(fn).not.toHaveBeenCalled();
  });

  it("routes private work only to the private chain", async () => {
    const router = createAiRouter({
      env: { ...env, MISTRAL_API_KEY: "m", LLM_CHAIN_PRIVATE: "mistral:paid-model" },
      modelFactory: fakeModel,
    });
    expect(await router.run("private", async ({ modelKey }) => modelKey)).toBe(
      "mistral:paid-model",
    );
  });

  it("reports no availability without keys", () => {
    const router = createAiRouter({
      env: { LLM_CHAIN_FAST: env.LLM_CHAIN_FAST },
      modelFactory: fakeModel,
    });
    expect(router.availability()).toEqual({ fast: false, smart: false, private: false });
  });
});
