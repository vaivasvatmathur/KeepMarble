import { glass, type GlassColour } from "@keepmarble/ui";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LocalDb } from "./db";
import { organise } from "./topics";

export async function loadMe(db: LocalDb, supabase: SupabaseClient): Promise<void> {
  const { data, error } = await supabase.from("profiles").select("display_name, welcomed, timezone, quiet_start, quiet_end, smart_time_enabled").single();
  if (error) throw new Error(error.message);
  const { quiet_start, quiet_end } = data as { quiet_start: string | null; quiet_end: string | null };
  await db.me.put({ key: "me", name: data.display_name, welcomed: data.welcomed, timezone: data.timezone,
    quietStart: quiet_start?.slice(0, 5) ?? null, quietEnd: quiet_end?.slice(0, 5) ?? null, smart: data.smart_time_enabled });
}

export async function saveMe(db: LocalDb, supabase: SupabaseClient, name: string): Promise<void> {
  const owner = (await supabase.auth.getSession()).data.session?.user.id;
  const { error } = await supabase.from("profiles").update({ display_name: name, welcomed: true }).eq("owner_id", owner);
  if (error) throw new Error(error.message);
  await db.me.update("me", { name, welcomed: true });
}

export async function addTopics(db: LocalDb, supabase: SupabaseClient, names: readonly string[]): Promise<void> {
  if (!names.length) return;
  const owner = (await supabase.auth.getSession()).data.session?.user.id;
  const colours = Object.keys(glass) as GlassColour[];
  const { error } = await supabase.from("topics").insert(names.map((name, i) => ({ owner_id: owner, name, colour: colours[i % colours.length] })));
  // Chosen on another device a moment ago: they are there, which is what matters.
  if (error && error.code !== "23505") throw new Error(error.message);
  await organise(db, supabase);
}

export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export async function setTimezone(db: LocalDb, supabase: SupabaseClient, zone: string, move: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_timezone", { p_timezone: zone, p_move: move });
  if (error) throw new Error(error.message);
  await db.me.update("me", { timezone: zone });
}

export async function saveTimes(db: LocalDb, supabase: SupabaseClient, t: { quietStart: string | null; quietEnd: string | null; smart: boolean }): Promise<void> {
  const old = await db.me.get("me");
  // Shown at once, and put back if the server does not take it.
  await db.me.update("me", t);
  const owner = (await supabase.auth.getSession()).data.session?.user.id;
  const { error } = await supabase.from("profiles").update({ quiet_start: t.quietStart, quiet_end: t.quietEnd, smart_time_enabled: t.smart }).eq("owner_id", owner);
  if (!error) return;
  if (old) await db.me.put(old);
  throw new Error(error.message);
}
