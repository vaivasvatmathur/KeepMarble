/** Phase 4 gates, against the real scheduler and sender on the local stack. A small server here plays the push service. */
import { execFileSync } from "node:child_process";
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import http from "node:http";
import { afterAll, beforeAll, expect, it } from "vitest";

const PERSON = "7e570000-0000-4000-8000-000000000001", RUNTIME = "supabase_edge_runtime_keepmarble";
const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const sql = (text: string) => execFileSync("docker", ["exec", "-i", "supabase_db_keepmarble", "psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"], { input: text, encoding: "utf8" }).trim();
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function until(what: string, ready: () => boolean | Promise<boolean>, ms: number) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (await ready()) return;
  throw new Error(`Waited too long: ${what}`);
}

const ecdh = createECDH("prime256v1"), auth = randomBytes(16);
ecdh.generateKeys();
/** RFC 8291, as a browser does it. */
function open(body: Buffer): { tag: string; title: string } {
  const salt = body.subarray(0, 16), sender = body.subarray(21, 21 + body[20]!), data = body.subarray(21 + body[20]!);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), sender]);
  const key = Buffer.from(hkdfSync("sha256", ecdh.computeSecret(sender), auth, info, 32));
  const d = createDecipheriv("aes-128-gcm", Buffer.from(hkdfSync("sha256", key, salt, "Content-Encoding: aes128gcm\0", 16)), Buffer.from(hkdfSync("sha256", key, salt, "Content-Encoding: nonce\0", 12)));
  d.setAuthTag(data.subarray(-16));
  const plain = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString());
}
const got: { at: number; tag: string; title: string }[] = [];
let answerAfter = 0;
const service = http.createServer((req, res) => {
  const parts: Buffer[] = [];
  req.on("data", (c: Buffer) => parts.push(c)).on("end", () => {
    got.push({ at: Date.now(), ...open(Buffer.concat(parts)) });
    setTimeout(() => res.writeHead(201).end(), answerAfter);
  });
});

const remove = () => sql(`delete from auth.users where id = '${PERSON}'`);
/** Notes with one reminder each, due at random within the given seconds from now. */
const plan = (prefix: string, n: number, from: number, to: number) => sql(`
  with n as (insert into public.notes (id, owner_id, title, is_private, edit_id, revision, updated_at)
    select gen_random_uuid(), '${PERSON}', '${prefix} ' || i, i % 10 = 0, gen_random_uuid(), i, now() from generate_series(1, ${n}) i returning id)
  insert into public.reminders (owner_id, note_id, local_time, timezone, next_fire_at)
    select '${PERSON}', id, now(), 'UTC', now() + (${from} + random() * ${to - from}) * interval '1 second' from n;`);

beforeAll(async () => {
  remove();
  await new Promise<void>((done) => service.listen(0, "0.0.0.0", done));
  // Docker Desktop has a name for this computer; on Linux it is the network's gateway.
  const host = process.platform === "linux" ? docker("network", "inspect", "supabase_network_keepmarble", "--format", "{{(index .IPAM.Config 0).Gateway}}") : "host.docker.internal";
  const subscription = { endpoint: `http://${host}:${(service.address() as { port: number }).port}/push`, keys: { p256dh: ecdh.getPublicKey("base64url"), auth: auth.toString("base64url") } };
  sql(`insert into auth.users (id, email) values ('${PERSON}', 'time@example.test');
    insert into public.devices (owner_id, kind, push_subscription) values ('${PERSON}', 'web_push', '${JSON.stringify(subscription)}');`);
});
afterAll(() => {
  service.close();
  remove();
});
const states = () => sql(`select status || ' ' || count(*) from public.reminder_deliveries where owner_id = '${PERSON}' and channel like 'push:%' group by status order by status`);

it("loses no reminder and shows no duplicate when the sender is killed midway", async () => {
  plan("crash", 60, -5, 0);
  answerAfter = 3000;
  sql("select private.fire_due(); select private.wake_dispatcher();");
  // Some have arrived and none has been reported back: the worst moment to die.
  await until("the first messages", () => got.length >= 20, 60_000);
  docker("kill", RUNTIME);
  const before = got.length, unsaved = states();
  docker("start", RUNTIME);
  answerAfter = 0;
  await sleep(4000);
  // The two minutes that the dead sender still holds them for are skipped.
  await until("all to be sent", () => {
    sql(`update public.reminder_deliveries set next_attempt_at = now() where owner_id = '${PERSON}' and status = 'pending'; select private.wake_dispatcher();`);
    return states() === "sent 60";
  }, 60_000).catch(() => undefined);
  const tags = new Set(got.map((g) => g.tag));
  console.log(`killed after ${before} of 60 arrived (${unsaved}); ${got.length} messages in all, ${tags.size} different tags, now ${states()}`);
  expect(unsaved).toBe("pending 60");
  expect(tags.size).toBe(60);
  expect(states()).toBe("sent 60");
  // Messages about one occurrence share a tag, and a browser shows one notification for a tag.
  expect(sql(`select count(*), count(distinct (reminder_id, occurrence_at)) from public.reminder_deliveries where owner_id = '${PERSON}' and channel = 'inbox'`)).toBe("60|60");
  expect(got.filter((g) => g.title === "You have a reminder").length).toBeGreaterThanOrEqual(6);
  expect(got.some((g) => /crash \d*0$/.test(g.title))).toBe(false);
});

it("sends at least 95% of 200 reminders within 90 seconds, on the real schedule", async () => {
  sql(`delete from public.notes where owner_id = '${PERSON}'`);
  got.length = 0;
  plan("timed", 200, 5, 65);
  const due = new Map(sql(`select id || ':' || extract(epoch from next_fire_at)::bigint || ' ' || extract(epoch from next_fire_at) * 1000 from public.reminders where owner_id = '${PERSON}'`)
    .split("\n").map((l) => l.split(" ") as [string, string]).map(([tag, at]) => [tag, Number(at)]));
  expect(due.size).toBe(200);
  await until("200 messages", () => new Set(got.map((g) => g.tag)).size >= 200, 170_000).catch(() => undefined);
  const late = [...due].map(([tag, at]) => (got.find((g) => g.tag === tag)?.at ?? Infinity) - at).sort((a, b) => a - b);
  const at = (p: number) => `${(late[Math.ceil(late.length * p) - 1]! / 1000).toFixed(1)} s`;
  const intime = late.filter((l) => l <= 90_000).length;
  console.log(`timed: ${intime} of 200 within 90 s; half within ${at(0.5)}, 95% within ${at(0.95)}, slowest ${at(1)}; ${got.length} messages`);
  expect(Math.min(...late)).toBeGreaterThanOrEqual(-1000);
  expect(intime).toBeGreaterThanOrEqual(190);
});
