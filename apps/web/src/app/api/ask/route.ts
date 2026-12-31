import { answer, getNotesForAI, type NotesDb } from "@keepmarble/ai";
import { z } from "zod";
import { isSameOrigin } from "@/lib/same-origin";
import { supabaseServer } from "@/lib/supabase-server";
import { router, streamLines } from "@/server/ai";

const input = z.object({ question: z.string().trim().min(1).max(500), chatId: z.uuid().nullable() });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Not allowed" }, { status: 403 });
  const body = input.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Ask a question of up to 500 characters" }, { status: 400 });
  const supabase = await supabaseServer();
  if (!(await supabase.auth.getClaims()).data?.claims) return Response.json({ error: "Sign in first" }, { status: 401 });
  const { question, chatId } = body.data;

  return streamLines(async function* () {
    const sources = await getNotesForAI(supabase as unknown as NotesDb, question);
    yield { type: "sources", sources: sources.map(({ number, noteId, title, text }) => ({ number, noteId, title, text: text.slice(0, 400) })) };
    const plain = (outcome: string) => ({ type: "end", outcome, cited: [], followUps: [], messageId: null, chatId });
    // Nothing relevant: no model is called, and no answer is counted.
    if (!sources.length) return yield plain("not_covered");
    if (!router.open(1).length) return yield plain("no_model");
    const { data: allowed, error } = await supabase.rpc("use_allowance", { p_kind: "ai_answers" });
    if (error) throw new Error("use_allowance failed");
    if (!allowed) return yield plain("limit");

    let text = "";
    for await (const event of answer({ router, question, sources, kind: "notes", signal: request.signal })) {
      if (event.type === "text") {
        text += event.text;
        yield event;
        continue;
      }
      let saved: { chatId: string; messageId: string } | null = null;
      if (event.outcome === "answered" && text) {
        // Every source sent is recorded, cited or not: if one becomes private, the answer is cleared.
        const { data, error: failed } = await supabase.rpc("save_exchange", {
          p_chat_id: chatId, p_question: question, p_answer: text,
          p_sources: sources.map((s) => ({ number: s.number, noteId: s.noteId, quote: s.text.slice(0, 300) })),
        });
        if (failed) console.warn("The answer was not saved", failed.code);
        else saved = data;
      }
      yield { ...event, messageId: saved?.messageId ?? null, chatId: saved?.chatId ?? chatId };
    }
  });
}
