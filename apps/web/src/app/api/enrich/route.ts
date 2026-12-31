import { z } from "zod";
import { isSameOrigin } from "@/lib/same-origin";
import { supabaseServer } from "@/lib/supabase-server";
import { fetchPage, FetchPageError } from "@/server/fetch-page";
import { readPage } from "@/server/read-page";

/** Reads the title and summary of a saved link. A failure leaves the note as it was. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Not allowed" }, { status: 403 });
  const body = z.object({ noteId: z.uuid() }).safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Unknown note" }, { status: 400 });
  const supabase = await supabaseServer();
  // The address comes from the person's own row, never from the request.
  const { data: note, error: readError } = await supabase
    .from("notes").select("url, is_private, site_name").eq("id", body.data.noteId).is("deleted_at", null).maybeSingle();
  if (readError) {
    console.error("enrich could not read the note", readError.code, readError.message);
    return Response.json({ error: "The note could not be read" }, { status: 500 });
  }
  // Visiting a private link would tell that site about it, so it is left alone.
  if (!note?.url || note.is_private || note.site_name) return Response.json({ status: "skipped" });
  try {
    const page = await fetchPage(note.url);
    const details = readPage(page.html, page.url);
    const { error } = await supabase.rpc("set_link_details", {
      p_note_id: body.data.noteId, p_url: note.url, p_canonical_url: details.canonicalUrl,
      p_site_name: details.siteName, p_title: details.title, p_summary: details.summary,
    });
    if (error) return Response.json({ error: "The link details were not saved" }, { status: 500 });
    return Response.json({ status: "read" });
  } catch (error) {
    if (error instanceof FetchPageError) return Response.json({ status: "unreadable", reason: error.reason });
    throw error;
  }
}
