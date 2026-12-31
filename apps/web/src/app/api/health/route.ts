import { env } from "@/env";

export const dynamic = "force-dynamic";
/** For an uptime check: 200 when the app and its database answer. */
export async function GET() {
  const up = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/is_up`, {
    method: "POST", headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, "content-type": "application/json" }, body: "{}",
    signal: AbortSignal.timeout(3000), cache: "no-store",
  }).then((r) => r.ok, () => false);
  return Response.json({ app: "up", database: up ? "up" : "down" }, { status: up ? 200 : 503, headers: { "cache-control": "no-store" } });
}
