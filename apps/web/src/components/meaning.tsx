"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { useStore } from "./store";

const none: readonly string[] = [];
/** Notes that mean something similar, even with other words. Asks our own database; no AI provider is involved. */
export function useMeaning(query: string): { ids: readonly string[]; looking: boolean } {
  const { base, sync } = useStore();
  const [found, setFound] = useState<{ query: string; ids: string[] } | null>(null);
  const text = query.trim();
  const on = base === "/app" && (sync === "saved" || sync === "saving") && text.length > 3;
  useEffect(() => {
    if (!on) return;
    let live = true;
    const timer = setTimeout(async () => {
      const supabase = supabaseBrowser();
      const finish = (ids: string[]) => { if (live) setFound({ query: text, ids }); };
      const { data } = await supabase.functions.invoke("embed", { body: { query: text } });
      if (!data?.embedding) return finish([]);
      const { data: rows } = await supabase.rpc("search_notes", { p_query: text, p_embedding: JSON.stringify(data.embedding), p_limit: 12 });
      finish(((rows ?? []) as { note_id: string }[]).map((r) => r.note_id));
    }, 450);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [text, on]);
  const done = found?.query === text;
  return { ids: on && done ? found.ids : none, looking: on && !done };
}
