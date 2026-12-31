import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";
import "./src/env";
import "./src/server/env";

const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
const dev = process.env.NODE_ENV === "development";

// No nonces: they would make every page dynamic, and the app shell must be static to
// open offline. The app never renders raw HTML. See docs/decisions/0005.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${supabase.origin}`,
  "font-src 'self'",
  `connect-src 'self' ${supabase.origin} ${supabase.origin.replace(/^http/, "ws")}`,
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  images: { qualities: [75, 85] },
  transpilePackages: ["@keepmarble/ai", "@keepmarble/core", "@keepmarble/marbles", "@keepmarble/ui"],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=()" },
      ],
    },
  ],
};
export default withSerwist(config);
