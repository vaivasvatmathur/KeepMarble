import { z } from "zod";

const key = z.string().trim().optional().transform((v) => v || undefined);
/** Server settings. Every key may be missing: the app then works without that service. */
export const serverEnv = z
  .object({
    GROQ_API_KEY: key,
    GROQ_MODEL: z.string().min(1).default("openai/gpt-oss-20b"),
    CLOUDFLARE_ACCOUNT_ID: key,
    CLOUDFLARE_API_TOKEN: key,
    CLOUDFLARE_MODEL: z.string().min(1).default("@cf/openai/gpt-oss-20b"),
    TAVILY_API_KEY: key,
    AI_FAKE: z.enum(["on", "off"]).default("off"),
  })
  .parse(process.env);
