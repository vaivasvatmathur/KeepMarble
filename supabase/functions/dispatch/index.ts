/**
 * Sends waiting notifications and removes files of deleted notes. pg_cron calls it when there is work.
 * The secret in the header lets it in; the database checks it. Nothing here is lost if it stops midway:
 * work is only handed out for two minutes, and the tag makes a repeat replace the first on the device.
 */
import * as webpush from "npm:web-push@4.0.0";

interface Delivery { id: string; subscription: webpush.PushSubscription | null; urgent: boolean; topic: string; payload: object }
interface Work { deliveries: Delivery[]; files: string[]; keys: { publicKey: string; privateKey: string; subject: string } }

const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const HALF_DAY = 43_200;
const STOP_AFTER_MS = 40_000;

const rpc = (name: string, args: object) => fetch(`${url}/rest/v1/rpc/${name}`, {
  method: "POST", headers: { apikey: anon, authorization: `Bearer ${anon}`, "content-type": "application/json" }, body: JSON.stringify(args),
});

async function send(d: Delivery, keys: Work["keys"]): Promise<number> {
  if (!d.subscription) return 410;
  try {
    const request = webpush.generateRequestDetails(d.subscription, JSON.stringify(d.payload), {
      vapidDetails: keys, TTL: HALF_DAY, topic: d.topic, urgency: d.urgent ? "high" : "normal", contentEncoding: "aes128gcm",
    });
    const res = await fetch(request.endpoint, {
      method: request.method, headers: request.headers as Record<string, string>, body: request.body,
      // A redirect could lead to an address that was never checked.
      redirect: "manual", signal: AbortSignal.timeout(10_000),
    });
    await res.body?.cancel();
    return res.status;
  } catch (error) {
    // Never the subscription or the text.
    console.error("push failed", (error as Error).name);
    return 0;
  }
}

async function removeFiles(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const res = await fetch(`${url}/storage/v1/object/attachments`, {
    method: "DELETE", headers: { apikey: service, authorization: `Bearer ${service}`, "content-type": "application/json" }, body: JSON.stringify({ prefixes: paths }),
  });
  await res.body?.cancel();
  if (!res.ok) console.error("files not removed", res.status);
  return res.ok ? paths : [];
}

Deno.serve(async (request) => {
  const p_secret = request.headers.get("x-dispatch-secret");
  if (!p_secret) return new Response("Not allowed", { status: 403 });
  const start = Date.now();
  let sent = 0;
  while (Date.now() - start < STOP_AFTER_MS) {
    const claimed = await rpc("claim_deliveries", { p_secret, p_limit: 50 });
    if (!claimed.ok) return new Response("Not allowed", { status: claimed.status === 401 || claimed.status === 403 ? 403 : 500 });
    const work: Work = await claimed.json();
    if (!work.deliveries.length && !work.files.length) break;
    const [results, files] = await Promise.all([
      Promise.all(work.deliveries.map(async (d) => ({ id: d.id, status: await send(d, work.keys) }))), removeFiles(work.files),
    ]);
    const saved = await rpc("finish_deliveries", { p_secret, p_results: results, p_files: files });
    if (!saved.ok) {
      console.error("finish_deliveries", saved.status);
      return new Response("Not saved", { status: 500 });
    }
    sent += results.filter((r) => r.status >= 200 && r.status < 300).length;
  }
  return Response.json({ sent });
});
