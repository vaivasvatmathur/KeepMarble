// Trial: gte-small inside the Edge runtime.
const session = new Supabase.ai.Session("gte-small");

Deno.serve(async (req) => {
  const { inputs } = await req.json();
  const started = performance.now();
  const embeddings = [];
  for (const input of inputs) {
    embeddings.push(await session.run(input, { mean_pool: true, normalize: true }));
  }
  return Response.json({ embeddings, ms: performance.now() - started });
});
