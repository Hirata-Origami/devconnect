import { isProviderId, type ProviderId } from "./providers";

export interface ChainLink {
  provider: ProviderId;
  model: string;
}

/**
 * Parses an ordered fallback chain such as
 * `google:gemini-flash-latest,groq:openai/gpt-oss-120b,openrouter:some/model:free`.
 * Only the first `:` separates provider from model, so model IDs may contain `:` and `/`.
 */
export function parseChain(raw: string | undefined): ChainLink[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const sep = part.indexOf(":");
      if (sep <= 0 || sep === part.length - 1) {
        throw new Error(`Invalid LLM chain entry "${part}". Expected "provider:model".`);
      }
      const provider = part.slice(0, sep);
      const model = part.slice(sep + 1);
      if (!isProviderId(provider)) {
        throw new Error(`Unknown LLM provider "${provider}" in chain entry "${part}".`);
      }
      return { provider, model };
    });
}

export function linkKey(link: ChainLink): string {
  return `${link.provider}:${link.model}`;
}
