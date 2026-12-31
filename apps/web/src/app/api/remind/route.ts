import { z } from "zod";
import { guard } from "@/server/guard";

const input = z.object({ id: z.uuid(), occurrence: z.iso.datetime({ offset: true }), action: z.enum(["done", "later"]) });
const TEN_MINUTES = 600_000;

/** The buttons on a notification. The service worker has no session of its own, only this site's cookies. */
export async function POST(request: Request) {
  const supabase = await guard(request, "remind");
  if (supabase instanceof Response) return supabase;
  const body = input.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Unknown reminder" }, { status: 400 });
  const { id, occurrence, action } = body.data;
  const { error } = await supabase.rpc("answer_reminder", {
    p_id: id, p_occurrence: occurrence, p_until: action === "later" ? new Date(Date.now() + TEN_MINUTES).toISOString() : null,
  });
  return error ? Response.json({ error: "That was not saved. Open the app to try again." }, { status: 500 }) : Response.json({ ok: true });
}
