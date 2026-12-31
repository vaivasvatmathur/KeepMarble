import { answer, fitSources } from "@keepmarble/ai";
import { z } from "zod";
import { isSameOrigin } from "@/lib/same-origin";
import { supabaseServer } from "@/lib/supabase-server";
import { router, searchWeb, streamLines } from "@/server/ai";

const input = z.object({ query: z.string().trim().min(1).max(200), messageId: z.uuid().nullable() });

/** Searches with exactly the words the person approved. No note text comes near this route. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Not allowed" }, { status: 403 });
  const body = input.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Write a search of up to 200 characters" }, { status: 400 });
  const supabase = await supabaseServer();
  if (!(await supabase.auth.getClaims()).data?.claims) return Response.json({ error: "Sign in first" }, { status: 401 });
  const search = searchWeb;
  const { query, messageId } = body.data;

  return streamLines(async function* () {
    if (!search) return yield { type: "end", outcome: "no_search", cited: [] };
    const { data: allowed, error } = await supabase.rpc("use_allowance", { p_kind: "web_lookups" });
    if (error) throw new Error("use_allowance failed");
    if (!allowed) return yield { type: "end", outcome: "limit", cited: [] };
    const sources = fitSources(await search(query));
    yield { type: "sources", sources: sources.map(({ number, title, url, text }) => ({ number, title, url, text: text.slice(0, 300) })) };
    if (!sources.length) return yield { type: "end", outcome: "not_covered", cited: [] };
    let text = "";
    for await (const event of answer({ router, question: query, sources, kind: "web", signal: request.signal })) {
      if (event.type === "text") text += event.text;
      else if (event.outcome === "answered" && text && messageId) {
        const { error: failed } = await supabase.rpc("save_web_answer", {
          p_message_id: messageId, p_answer: text, p_sources: sources.map(({ number, title, url }) => ({ number, title, url })),
        });
        if (failed) console.warn("The web answer was not saved", failed.code);
      }
      yield event;
    }
  });
}
