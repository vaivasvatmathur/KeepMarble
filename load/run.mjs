/**
 * Load test on the LOCAL stack only: pnpm load
 * Makes test people with notes, sends real API traffic at rising levels, prints speed and errors,
 * then removes everything it made. Options: PEOPLE=200 NOTES=200 LEVELS=20,60,150 SECONDS=8
 */
import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";

const PEOPLE = Number(process.env.PEOPLE ?? 200), NOTES = Number(process.env.NOTES ?? 200);
const LEVELS = (process.env.LEVELS ?? "20,60,150").split(",").map(Number), SECONDS = Number(process.env.SECONDS ?? 8);
const root = new URL("..", import.meta.url);
const status = execFileSync("pnpm exec supabase status -o env", { cwd: root, encoding: "utf8", shell: true, stdio: ["ignore", "pipe", "ignore"] });
const local = (key) => new RegExp(`^${key}="?([^"\\r\\n]+)`, "m").exec(status)[1];
const url = local("API_URL");
if (new URL(url).hostname !== "127.0.0.1") throw new Error("This test runs only against the local stack");

const sql = (text) => execFileSync("docker", ["exec", "-i", "supabase_db_keepmarble", "psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"], { input: text, encoding: "utf8" }).trim();
const idOf = (n) => `10ad0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const clean = () => sql("delete from auth.users where email like 'load-%@example.test'");
const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const tokenOf = (id) => {
  const body = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: id, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${body}.${createHmac("sha256", local("JWT_SECRET")).update(body).digest("base64url")}`;
};
const vector = () => `[${Array.from({ length: 384 }, () => (Math.random() - 0.5).toFixed(3)).join(",")}]`;

function seed() {
  sql(`
    insert into auth.users (id, email) select ('10ad0000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'load-' || n || '@example.test' from generate_series(1, ${PEOPLE}) n;
    insert into public.notes (id, owner_id, title, body_text, edit_id, revision, updated_at)
      select gen_random_uuid(), ('10ad0000-0000-4000-8000-' || lpad(p::text, 12, '0'))::uuid, 'Note ' || n || ' about ' || (array['bread','garden','travel','music','work'])[1 + n % 5],
        repeat('some ordinary words about daily things and plans ', 8), gen_random_uuid(), n, now() - n * interval '1 hour'
      from generate_series(1, ${PEOPLE}) p, generate_series(1, ${NOTES}) n;
    update private.sync_counters set revision = ${NOTES} where owner_id in (select id from auth.users where email like 'load-%@example.test');
    create temp table v as select n, (select ('[' || string_agg(round((random() - 0.5)::numeric, 3)::text, ',') || ']')::extensions.halfvec(384) from generate_series(1, 384 + 0 * n)) as e from generate_series(1, 200) n;
    update public.note_chunks c set embedding = v.e from v where v.n = 1 + c.id % 200 and c.owner_id in (select id from auth.users where email like 'load-%@example.test');
    analyze public.notes; analyze public.note_chunks;`);
}

const tokens = Array.from({ length: PEOPLE }, (_, i) => tokenOf(idOf(i + 1)));
const call = (token, name, body) => fetch(`${url}/rest/v1/rpc/${name}`, {
  method: "POST", signal: AbortSignal.timeout(15_000),
  headers: { apikey: local("PUBLISHABLE_KEY"), authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body),
});
/** What an open app does, by share of requests. */
const jobs = [
  ["check for changes", 0.7, (t) => call(t, "pull_notes", { p_after: NOTES + 1000 })],
  ["save a note", 0.14, (t) => call(t, "push_note", { p_note_id: randomUUID(), p_edit_id: randomUUID(), p_base_edit_id: null, p_edited_at: new Date().toISOString(), p_content: { title: "Load", body_text: "a few words" } })],
  ["first load of 200 notes", 0.04, (t) => call(t, "pull_notes", { p_after: 0 })],
  ["search", 0.07, (t) => call(t, "search_notes", { p_query: "bread", p_embedding: vector() })],
  ["find for Ask", 0.05, (t) => call(t, "passages_for_ai", { p_query: "what about bread", p_embedding: vector() })],
];

async function level(workers) {
  const times = new Map(jobs.map(([name]) => [name, []]));
  const errors = new Map();
  const start = performance.now(), end = start + SECONDS * 1000;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (performance.now() < end) {
      let roll = Math.random();
      const [name, , run] = jobs.find(([, share]) => (roll -= share) < 0) ?? jobs[0];
      const began = performance.now();
      try {
        const res = await run(tokens[Math.floor(Math.random() * PEOPLE)]);
        await res.arrayBuffer();
        if (!res.ok) errors.set(res.status, (errors.get(res.status) ?? 0) + 1);
        else times.get(name).push(performance.now() - began);
      } catch (error) {
        errors.set(error.name, (errors.get(error.name) ?? 0) + 1);
      }
    }
  }));
  const at = (list, p) => (list.length ? list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))].toFixed(0) : "-");
  const all = [...times.values()].flat();
  console.log(`\n${workers} at once: ${(all.length / ((performance.now() - start) / 1000)).toFixed(0)} requests a second, p50 ${at(all, 0.5)} ms, p95 ${at(all, 0.95)} ms, p99 ${at(all, 0.99)} ms, errors ${errors.size ? JSON.stringify([...errors]) : "none"}`);
  for (const [name, list] of times) console.log(`  ${name.padEnd(24)} ${String(list.length).padStart(6)}  p50 ${at(list, 0.5).padStart(5)}  p95 ${at(list, 0.95).padStart(5)}`);
}

clean();
try {
  seed();
  console.log(`${PEOPLE} people, ${PEOPLE * NOTES} notes`);
  for (const n of LEVELS) await level(n);
} finally {
  clean();
}
