import { glass, type GlassColour } from "@keepmarble/ui";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LocalDb } from "./db";
import { organise } from "./topics";

export async function loadMe(db: LocalDb, supabase: SupabaseClient): Promise<void> {
  const { data, error } = await supabase.from("profiles").select("display_name, welcomed").single();
  if (error) throw new Error(error.message);
  await db.me.put({ key: "me", name: data.display_name, welcomed: data.welcomed });
}

export async function saveMe(db: LocalDb, supabase: SupabaseClient, name: string): Promise<void> {
  const owner = (await supabase.auth.getSession()).data.session?.user.id;
  const { error } = await supabase.from("profiles").update({ display_name: name, welcomed: true }).eq("owner_id", owner);
  if (error) throw new Error(error.message);
  await db.me.put({ key: "me", name, welcomed: true });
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
