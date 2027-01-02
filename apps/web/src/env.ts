import { z } from "zod";

// Next.js inlines these names at build time, so each must be written out in full.
export const env = z
  .object({
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
    NEXT_PUBLIC_SITE_URL: z.url(),
    NEXT_PUBLIC_GOOGLE_SIGN_IN: z.enum(["on", "off"]).default("off"),
    // Empty until installers are published. The download page then says so.
    NEXT_PUBLIC_DESKTOP_RELEASE: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).default(""),
  })
  .parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_GOOGLE_SIGN_IN: process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN,
    NEXT_PUBLIC_DESKTOP_RELEASE: process.env.NEXT_PUBLIC_DESKTOP_RELEASE,
  });
