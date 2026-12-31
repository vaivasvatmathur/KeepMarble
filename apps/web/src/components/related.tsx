"use client";
import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useEffect, useState } from "react";
import { nameOf } from "@/lib/marble-of";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { useStore } from "./store";

const none: readonly string[] = [];
/** Asks after a short rest, so moving through the list does not ask for each note. */
export function useRelated(noteId: string | null): readonly string[] {
  const { base, sync } = useStore();
  const [found, setFound] = useState<{ of: string; ids: string[] } | null>(null);
  const online = base === "/app" && sync === "saved";
  useEffect(() => {
    if (!noteId || !online) return;
    let live = true;
    const timer = setTimeout(() => {
      void supabaseBrowser().rpc("related_notes", { p_note_id: noteId }).then(({ data }) => {
        if (live && data) setFound({ of: noteId, ids: (data as { note_id: string }[]).map((r) => r.note_id) });
      });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [noteId, online]);
  return found && found.of === noteId ? found.ids : none;
}

/** The threads between marbles, in words. */
export function Related({ noteId }: { noteId: string }) {
  const { db, base } = useStore();
  const ids = useRelated(noteId);
  const notes = useLiveQuery(async () => (await db.notes.bulkGet([...ids])).filter((n) => n && !n.deleted_at), [db, ids]) ?? [];
  if (!notes.length) return null;
  return (
    <section aria-labelledby="related">
      <h2 id="related" className="mb-2 font-semibold">Related notes</h2>
      <ul className="panel divide-y divide-line">
        {notes.map((n) => n && <li key={n.id}><Link href={`${base}/note?id=${n.id}`} className="flex min-h-11 items-center px-4 py-2 wrap-anywhere hover:underline">{nameOf(n)}</Link></li>)}
      </ul>
    </section>
  );
}
