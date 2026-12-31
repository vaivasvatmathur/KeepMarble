/**
 * Makes embeddings inside our own Supabase project, so private notes may use it.
 * {} embeds the caller's next two waiting texts. { "query": "…" } returns one embedding.
 * Every database call carries the caller's token, so access rules decide what it can see.
 */
declare const Supabase: { ai: { Session: new (model: string) => { run(text: string, o: object): Promise<number[]> } } };
const session = new Supabase.ai.Session("gte-small");
const embed = (text: string) => session.run(text, { mean_pool: true, normalize: true });

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-region",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  const authorization = request.headers.get("authorization"), apikey = request.headers.get("apikey");
  if (!authorization || !apikey) return reply({ error: "Sign in first" }, 401);
  const rpc = (name: string, args: object = {}) =>
    fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
      method: "POST", headers: { authorization, apikey, "content-type": "application/json" }, body: JSON.stringify(args),
    });

  // The database checks the token. This also stops strangers from using the model.
  const waiting = await rpc("next_to_embed");
  if (!waiting.ok) return reply({ error: "Not allowed" }, waiting.status === 401 ? 401 : 403);
  // This is the heaviest work in the system, so each person has a share of it.
  const allowed = await rpc("allow_request", { p_kind: "embed" });
  if (!allowed.ok || !(await allowed.json())) return reply({ error: "Wait a minute" }, 429);
  const { query } = await request.json().catch(() => ({}));
  if (typeof query === "string") return reply({ embedding: await embed(query.slice(0, 500)) });

  const rows: { kind: string; id: string; input: string }[] = await waiting.json();
  for (const { kind, id, input } of rows) {
    const saved = await rpc("save_embedding", { p_kind: kind, p_id: id, p_embedding: JSON.stringify(await embed(input)) });
    if (!saved.ok) {
      console.error("save_embedding", saved.status, await saved.text());
      return reply({ error: "The embedding was not saved" }, 500);
    }
  }
  return reply({ done: rows.length });
});
