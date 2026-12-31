// 1,500 chunks of ~200 words. Real gte-small vectors for a sample; the rest are
// noisy copies, because this measures search cost and exactness, not quality.
import pg from "pg";
const FN = "http://127.0.0.1:54321/functions/v1/embed";
const embed = async (inputs) => {
  const r = await fetch(FN, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ inputs }), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
};
const subjects = ["sourdough starter feeding", "bicycle brake repair", "tomato seedlings indoors", "tax receipt filing", "train tickets to Jaipur", "guitar chord practice", "postgres index tuning", "birthday gift ideas", "knee stretching routine", "watercolour paper weights"];
const long = (s, i) => Array.from({ length: 20 }, (_, k) => `Note ${i} on ${s}, step ${k}: remember this detail.`).join(" ");
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) - 0.5;

const t0 = performance.now();
const real = [];
const batches = [];
for (let b = 0; b < 8; b++) {
  const r = await embed(Array.from({ length: 5 }, (_, k) => long(subjects[(b * 5 + k) % 10], b * 5 + k)));
  batches.push(Math.round(r.ms / 5));
  real.push(...r.embeddings);
}
console.log({ dims: real[0].length, realChunks: real.length, wallMs: Math.round(performance.now() - t0), msPerChunkByBatch: batches });

const db = new pg.Client("postgresql://postgres:postgres@127.0.0.1:54322/postgres");
await db.connect();
await db.query(`create extension if not exists vector with schema extensions;
  create temp table c (id int, owner_id uuid, subject text, e extensions.halfvec(384))`);
const owners = Array.from({ length: 10 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);
for (const [o, owner] of owners.entries()) {
  const rows = Array.from({ length: 1500 }, (_, i) => {
    const e = real[i % real.length].map((x) => (x + rnd() * 0.02).toFixed(5));
    return { id: o * 1500 + i, s: subjects[i % 10], e: `[${e}]` };
  });
  await db.query("insert into c select x.id, $1, x.s, x.e::extensions.halfvec from jsonb_to_recordset($2) x(id int, s text, e text)", [owner, JSON.stringify(rows)]);
}
await db.query("create index on c (owner_id); analyze c");
let hits = 0;
const ms = [];
for (let i = 0; i < 100; i++) {
  if (i < 10) var q = (await embed([subjects[i]])).embeddings[0], want = subjects[i], cache = (globalThis.cache ??= []), _ = cache.push([q, want]);
  const [vec, subject] = globalThis.cache[i % 10];
  const t = performance.now();
  const r = await db.query("select subject from c where owner_id = $1 order by e operator(extensions.<=>) $2::extensions.halfvec limit 5", [owners[i % 10], JSON.stringify(vec)]);
  ms.push(performance.now() - t);
  if (r.rows.every((x) => x.subject === subject)) hits++;
}
ms.sort((a, b) => a - b);
const plan = await db.query("explain analyze select id from c where owner_id = $1 order by e operator(extensions.<=>) $2::extensions.halfvec limit 5", [owners[0], JSON.stringify(real[0])]);
console.log({ rows: 15000, owners: 10, queries: 100, allTop5OnSubject: hits, p50: ms[50].toFixed(1), p95: ms[95].toFixed(1) });
console.log(plan.rows.map((r) => r["QUERY PLAN"]).join("\n"));
await db.end();
