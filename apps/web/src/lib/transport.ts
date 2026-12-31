import { pullResult, pushResult } from "@keepmarble/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { RefusedError, type Transport } from "@/local/sync";

/** Codes that asking again cannot fix: over the limit, not allowed, or invalid data. */
const refused = (code: string) => code === "KM001" || code === "42501" || /^(22|23)/.test(code);

export function supabaseTransport(supabase: SupabaseClient): Transport {
  async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await supabase.rpc(name, args);
    if (!error) return data;
    if (refused(error.code)) throw new RefusedError(error.message);
    throw new Error(`${name}: ${error.message}`);
  }
  return {
    push: async (e) =>
      pushResult.parse(
        await call("push_note", {
          p_note_id: e.noteId, p_edit_id: e.editId, p_base_edit_id: e.baseEditId,
          p_edited_at: e.editedAt, p_content: e.content,
        }),
      ),
    purge: async (id) => {
      const paths = (await call("purge_note", { p_note_id: id })) as string[];
      if (paths.length) await supabase.storage.from("attachments").remove(paths);
    },
    call: async ({ name, args }) => {
      await call(name, args);
    },
    pull: async (after) => pullResult.parse(await call("pull_notes", { p_after: after })),
  };
}
