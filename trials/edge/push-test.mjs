// Acts as the push service: decrypts the body and verifies the VAPID signature.
import http from "node:http";
import crypto from "node:crypto";
import * as ece from "http_ece";
import * as webpush from "web-push";

const FN = "http://127.0.0.1:54321/functions/v1/push";
const PORT = 8099;
const vapid = webpush.generateVAPIDKeys();
const ecdh = crypto.createECDH("prime256v1");
ecdh.generateKeys();
const auth = crypto.randomBytes(16);
const b64 = (b) => b.toString("base64url");

let received;
const server = http.createServer((req, res) => {
  const parts = [];
  req.on("data", (c) => parts.push(c));
  req.on("end", () => {
    received = { headers: req.headers, body: Buffer.concat(parts) };
    res.writeHead(201).end();
  });
});
await new Promise((r) => server.listen(PORT, "0.0.0.0", r));

function verifyVapid(header) {
  const { t, k } = Object.fromEntries(
    header.replace(/^vapid /, "").split(",").map((p) => p.trim().split(/=(.*)/s).slice(0, 2)),
  );
  const [h, p, s] = t.split(".");
  const raw = Buffer.from(k, "base64url");
  const key = crypto.createPublicKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", x: b64(raw.subarray(1, 33)), y: b64(raw.subarray(33)) },
  });
  const ok = crypto.verify("sha256", Buffer.from(`${h}.${p}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"));
  return { ok, sameKey: k === vapid.publicKey, claims: JSON.parse(Buffer.from(p, "base64url")) };
}

const payload = { title: "You have a reminder", tag: "occurrence-1" };
const times = [];
let failures = 0;
for (let i = 0; i < 10; i++) {
  received = undefined;
  const t0 = performance.now();
  const r = await fetch(FN, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      subscription: { endpoint: `http://host.docker.internal:${PORT}/push/abc`, keys: { p256dh: b64(ecdh.getPublicKey()), auth: b64(auth) } },
      vapid: { subject: "mailto:trial@example.test", ...vapid },
      payload,
      topic: "occurrence-1",
    }),
  });
  const text = await r.text();
  times.push(performance.now() - t0);
  if (!received) { failures++; console.log("no delivery", r.status, text.slice(0, 500)); continue; }
  const plain = ece.decrypt(received.body, { version: "aes128gcm", privateKey: ecdh, authSecret: auth }).toString();
  const v = verifyVapid(received.headers.authorization);
  const good = plain === JSON.stringify(payload) && v.ok && v.sameKey;
  if (!good) failures++;
  if (i === 0) console.log({ function: text, encoding: received.headers["content-encoding"], plain, vapid: v });
}
console.log({ sent: 10, failures, ms: times.map(Math.round) });
server.close();
process.exit(failures ? 1 : 0);
