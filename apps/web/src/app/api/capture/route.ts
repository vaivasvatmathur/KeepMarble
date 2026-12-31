import { readCapture } from "@keepmarble/core";
import { z } from "zod";
import { isSameOrigin } from "@/lib/same-origin";
import { supabaseServer } from "@/lib/supabase-server";

const input = z.object({
  idempotencyKey: z.uuid(),
  text: z.string().min(1).max(200_000),
  isPrivate: z.boolean().default(false),
});

/** Saves one note. The key is also its ID, so a repeat returns the same note. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Not allowed" }, { status: 403 });
  const body = input.safeParse(await request.json().catch(() => null));
  const parsed = body.success ? readCapture(body.data.text) : null;
  if (!body.success || !parsed) return Response.json({ error: "Send some text to save" }, { status: 400 });
  const { idempotencyKey: id, isPrivate } = body.data;
  const now = new Date().toISOString();
  const { data, error } = await (await supabaseServer()).rpc("push_note", {
    p_note_id: id,
    p_edit_id: id,
    p_base_edit_id: null,
    p_edited_at: now,
    p_content: { ...parsed, is_private: isPrivate, is_pinned: false, body_json: null, created_at: now, deleted_at: null },
  });
  if (error?.code === "42501") return Response.json({ error: "Sign in first" }, { status: 401 });
  if (error?.code === "KM001") return Response.json({ error: error.message }, { status: 409 });
  if (error) return Response.json({ error: "The note was not saved. Try again." }, { status: 500 });
  if (data.status === "purged") return Response.json({ error: "That note was deleted" }, { status: 410 });
  return Response.json({ note: data.note }, { status: data.status === "repeated" ? 200 : 201 });
}
