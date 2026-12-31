// Trial: can the Edge runtime encrypt (aes128gcm) and sign (VAPID) a Web Push?
// Keys arrive in the request because this is a local, throwaway trial.
import * as webpush from "npm:web-push@4.0.0";

Deno.serve(async (req) => {
  const { subscription, vapid, payload, topic } = await req.json();
  const started = performance.now();
  const details = webpush.generateRequestDetails(subscription, JSON.stringify(payload), {
    vapidDetails: vapid,
    TTL: 60,
    topic,
    contentEncoding: "aes128gcm",
  });
  const cryptoMs = performance.now() - started;
  const res = await fetch(details.endpoint, {
    method: details.method,
    headers: details.headers as Record<string, string>,
    body: details.body,
  });
  return Response.json({ status: res.status, cryptoMs, response: await res.text() });
});
