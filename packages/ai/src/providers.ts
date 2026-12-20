import { createCerebras } from "@ai-sdk/cerebras";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createMistral } from "@ai-sdk/mistral";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";

/** Every provider DevConnect can route to. Add a new one here and in `PROVIDER_KEY_ENV`. */
export const PROVIDERS = ["google", "groq", "openrouter", "cerebras", "mistral"] as const;
export type ProviderId = (typeof PROVIDERS)[number];

/** The env var holding each provider's API key. */
export const PROVIDER_KEY_ENV: Record<ProviderId, string> = {
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  groq: "GROQ_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  cerebras: "CEREBRAS_API_KEY",
  mistral: "MISTRAL_API_KEY",
};

type ModelFactory = (apiKey: string, modelId: string) => LanguageModel;

const factories: Record<ProviderId, ModelFactory> = {
  google: (apiKey, id) => createGoogleGenerativeAI({ apiKey })(id),
  groq: (apiKey, id) => createGroq({ apiKey })(id),
  openrouter: (apiKey, id) => createOpenRouter({ apiKey }).chat(id),
  cerebras: (apiKey, id) => createCerebras({ apiKey })(id),
  mistral: (apiKey, id) => createMistral({ apiKey })(id),
};

export function isProviderId(value: string): value is ProviderId {
  return (PROVIDERS as readonly string[]).includes(value);
}

export function createLanguageModel(
  provider: ProviderId,
  modelId: string,
  apiKey: string,
): LanguageModel {
  return factories[provider](apiKey, modelId);
}
