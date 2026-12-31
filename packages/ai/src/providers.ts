import { createGroq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { Limits, Provider } from "./router";

export interface ProviderSettings {
  GROQ_API_KEY?: string | undefined;
  GROQ_MODEL: string;
  CLOUDFLARE_ACCOUNT_ID?: string | undefined;
  CLOUDFLARE_API_TOKEN?: string | undefined;
  CLOUDFLARE_MODEL: string;
}
/** The lowest figures Groq's documentation showed on 31 December 2026. A real 429 also closes a provider. */
const careful: Limits = { requestsPerMinute: 10, requestsPerDay: 100, tokensPerMinute: 8_000, tokensPerDay: 200_000 };

/** Groq first, then Cloudflare. Missing keys leave the list shorter, or empty. */
export function providersFrom(s: ProviderSettings): Provider[] {
  const list: Provider[] = [];
  if (s.GROQ_API_KEY) list.push({ id: "groq", model: createGroq({ apiKey: s.GROQ_API_KEY })(s.GROQ_MODEL), limits: careful });
  if (s.CLOUDFLARE_ACCOUNT_ID && s.CLOUDFLARE_API_TOKEN) {
    const cloudflare = createOpenAICompatible({
      name: "cloudflare", apiKey: s.CLOUDFLARE_API_TOKEN, includeUsage: true,
      baseURL: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(s.CLOUDFLARE_ACCOUNT_ID)}/ai/v1`,
    });
    list.push({ id: "cloudflare", model: cloudflare(s.CLOUDFLARE_MODEL), limits: careful });
  }
  return list;
}
