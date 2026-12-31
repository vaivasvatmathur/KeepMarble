import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { notes } from "./notes";

const EMAIL = "eval@example.test";
export const local = (() => {
  const out = execSync("pnpm exec supabase status -o env", { cwd: new URL("../..", import.meta.url), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return (key: string) => new RegExp(`^${key}="?([^"\\r\\n]+)`, "m").exec(out)![1]!;
})();

/** Signs in a test person on the local stack and loads the notes. A second run reuses them. */
export async function prepare(): Promise<SupabaseClient> {
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(local("API_URL"), local("SECRET_KEY"), options);
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: EMAIL });
  if (link.error) throw link.error;
  const db = createClient(local("API_URL"), local("PUBLISHABLE_KEY"), options);
  const { error } = await db.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "email" });
  if (error) throw error;

  const { data: old } = await db.from("notes").select("id, title, body_text, is_private, edit_id");
  const have = new Map((old ?? []).map((n) => [n.id, n]));
  for (const n of notes) {
    const now = have.get(n.id);
    if (now && now.title === n.title && now.body_text === n.text && now.is_private === n.isPrivate) continue;
    const { error: failed } = await db.rpc("push_note", {
      p_note_id: n.id, p_edit_id: crypto.randomUUID(), p_base_edit_id: now?.edit_id ?? null, p_edited_at: new Date().toISOString(),
      p_content: { kind: "text", title: n.title, body_text: n.text, is_private: n.isPrivate },
    });
    if (failed) throw new Error(failed.message);
  }
  const started = Date.now();
  let embedded = 0;
  for (;;) {
    const { data, error: failed } = await db.functions.invoke("embed", { body: {} });
    if (failed) throw failed;
    embedded += data.done;
    if (!data.done) break;
  }
  if (embedded) console.log(`embedded ${embedded} texts in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  return db;
}
