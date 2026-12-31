import "server-only";
import { isSameOrigin } from "@/lib/same-origin";
import { supabaseServer } from "@/lib/supabase-server";

const MAX_BYTES = 1_000_000;
const no = (status: number, error: string, headers?: Record<string, string>) => Response.json({ error }, { status, ...(headers ? { headers } : {}) });

/** Every API route starts here: this site only, a sensible size, signed in, and within the limit a minute. */
export async function guard(request: Request, kind: "ask" | "web" | "enrich" | "capture" | "remind") {
  if (!isSameOrigin(request)) return no(403, "Not allowed");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return no(413, "That is too much text for one note");
  const supabase = await supabaseServer();
  if (!(await supabase.auth.getClaims()).data?.claims) return no(401, "Sign in first");
  const { data, error } = await supabase.rpc("allow_request", { p_kind: kind });
  if (error) {
    console.error("allow_request failed", error.code);
    return no(503, "The server is busy. Try again in a minute.", { "retry-after": "60" });
  }
  return data ? supabase : no(429, "That was a lot at once. Wait a minute, then try again.", { "retry-after": "60" });
}
