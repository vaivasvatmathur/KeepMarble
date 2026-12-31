"use client";
import { arrange } from "@keepmarble/marbles/arrange";
import { useLiveQuery } from "dexie-react-hooks";
import { LayoutGrid, List, Lock, LockOpen, Pin, PinOff, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type Ref } from "react";
import { bagName, isDue, marbleOf, marbleOfBag, nameOf, wordsFor } from "@/lib/marble-of";
import { useNow } from "@/lib/preferences";
import type { LocalNote } from "@/local/db";
import { deleteForGood, editNote, moveToBin, restore, searchLocal } from "@/local/notes";
import { Capture } from "./capture";
import { Confirm } from "./confirm";
import { MarbleTray, type MarbleTrayHandle } from "./marble-tray";
import { NoteImage } from "./note-image";
import { useStore } from "./store";

export function Tray({ marbles }: { marbles?: Ref<MarbleTrayHandle> }) {
  const { db, base } = useStore();
  const router = useRouter();
  const now = useNow();
  const own = useRef<MarbleTrayHandle>(null);
  const picture = marbles ?? own;
  const [view, setView] = useState<"grid" | "list">("grid");
  const [inBin, setInBin] = useState(false);
  const [query, setQuery] = useState("");
  const [bagId, setBagId] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [deleting, setDeleting] = useState<LocalNote | null>(null);
  const all = useLiveQuery(() => db.notes.toArray(), [db]);

  const { notes, shown, bag, bags } = useMemo(() => {
    const here = searchLocal((all ?? []).filter((n) => Boolean(n.deleted_at) === inBin), query);
    const parts = arrange(here.map((note) => ({
      note, id: note.id, topic: note.marks?.topic?.name ?? null, due: isDue(note, now), pinned: note.is_pinned, updated: note.updated_at,
    })));
    const open = parts.bags.find((b) => b.id === bagId);
    const inside = open ? arrange(open.items) : parts;
    return {
      notes: inside.order.map((i) => i.note),
      shown: [...inside.singles.map((i) => marbleOf(i.note, now)), ...inside.bags.map(marbleOfBag)],
      bag: open,
      bags: open ? [] : parts.bags,
    };
  }, [all, inBin, query, bagId, now]);

  const pin = (n: LocalNote) => {
    void editNote(db, n.id, { is_pinned: !n.is_pinned });
    setSaid(`${n.is_pinned ? "Unpinned" : "Pinned"} ${nameOf(n)}`);
  };
  const bin = (n: LocalNote) => {
    void moveToBin(db, n.id);
    setSaid(`Moved ${nameOf(n)} to the bin`);
  };
  const open = (id: string) => (id.startsWith("bag:") ? setBagId(id) : router.push(`${base}/note?id=${id}`));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">{inBin ? "Bin" : "Tray"}</h1>
      {!inBin && <Capture onSaved={setSaid} />}
      {shown.length > 0 && (
        <MarbleTray ref={picture} marbles={shown} focused={focused} onOpen={open} className={`border-b-2 border-line ${shown.length > 12 ? "h-64 md:h-80" : "h-40"}`}
          {...(inBin ? {} : { onZone: (id: string, zone: "pin" | "bin") => {
            const n = notes.find((o) => o.id === id);
            if (!n) return;
            if (zone === "bin") bin(n);
            else if (!n.is_pinned) pin(n);
          } })} />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" aria-label="Search notes" placeholder="Search notes" value={query} onChange={(e) => { setQuery(e.target.value); setBagId(null); }} className="field min-w-[min(12rem,100%)] flex-1" />
        <button className="icon-btn" aria-pressed={view === "list"} aria-label="Show as a list" onClick={() => setView("list")}><List size={20} aria-hidden /></button>
        <button className="icon-btn" aria-pressed={view === "grid"} aria-label="Show as a grid" onClick={() => setView("grid")}><LayoutGrid size={20} aria-hidden /></button>
        <button className="btn" onClick={() => { setInBin(!inBin); setBagId(null); }}>{inBin ? "Back to the tray" : "Open the bin"}</button>
      </div>
      <p role="status" className="sr-only">{said}</p>
      {bag && (
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-semibold">{bagName(bag)}</h2>
          <button className="btn" onClick={() => setBagId(null)}>Show all notes</button>
        </div>
      )}
      {bags.length > 0 && (
        <ul aria-label="Bags" className="flex flex-wrap gap-2">
          {bags.map((b) => <li key={b.id}><button className="btn" onClick={() => setBagId(b.id)}>{bagName(b)}</button></li>)}
        </ul>
      )}
      {all && notes.length === 0 && (
        <p className="text-quiet">
          {query ? "No notes match. Try fewer words." : inBin ? "The bin is empty." : "Nothing here yet. Save your first thought above."}
        </p>
      )}
      <ul aria-label={inBin ? "Notes in the bin" : "Notes"} className={view === "grid" ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" : "flex flex-col gap-2"}>
        {notes.map((n) => {
          const name = nameOf(n);
          const facts = wordsFor(n, now);
          return (
            <li key={n.id} className="panel flex min-w-0 flex-col gap-2 p-4" onFocus={() => setFocused(n.id)} onBlur={() => setFocused(null)}>
              <Link href={`${base}/note?id=${n.id}`} className="font-semibold wrap-anywhere hover:underline">{name}</Link>
              {n.kind === "image" && <NoteImage noteId={n.id} alt="" className="max-h-48 w-full rounded-panel object-cover" />}
              {facts.length > 0 && <p className="text-sm text-quiet">{facts.join(" · ")}</p>}
              {n.site_name && <p className="text-sm text-quiet">{n.site_name}</p>}
              {(n.summary || n.body_text) && <p className="line-clamp-3 text-sm wrap-anywhere text-quiet">{n.summary || n.body_text}</p>}
              <div className="mt-auto -mb-2 -ml-2 flex flex-wrap">
                {inBin ? (
                  <>
                    <button className="icon-btn" aria-label={`Restore ${name}`} onClick={() => { void restore(db, n.id); setSaid(`Restored ${name}`); }}><RotateCcw size={18} aria-hidden /></button>
                    <button className="icon-btn" aria-label={`Delete ${name} for good`} onClick={() => setDeleting(n)}><Trash2 size={18} aria-hidden /></button>
                  </>
                ) : (
                  <>
                    <button className="icon-btn" data-tour="pin" aria-label={`${n.is_pinned ? "Unpin" : "Pin"} ${name}`} onClick={() => pin(n)}>
                      {n.is_pinned ? <PinOff size={18} aria-hidden /> : <Pin size={18} aria-hidden />}
                    </button>
                    <button className="icon-btn" aria-label={`Make ${name} ${n.is_private ? "not private" : "private"}`} onClick={() => void editNote(db, n.id, { is_private: !n.is_private })}>
                      {n.is_private ? <LockOpen size={18} aria-hidden /> : <Lock size={18} aria-hidden />}
                    </button>
                    <button className="icon-btn" aria-label={`Move ${name} to the bin`} onClick={() => bin(n)}><Trash2 size={18} aria-hidden /></button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {deleting && (
        <Confirm title="Delete this note for good?" detail={`“${nameOf(deleting)}” will be removed from every device. This cannot be undone.`}
          action="Delete for good" onClose={() => setDeleting(null)}
          onConfirm={() => {
            if (typeof picture === "object") picture?.current?.shatter(deleting.id);
            void deleteForGood(db, deleting.id);
            setSaid("Note deleted for good");
          }} />
      )}
    </div>
  );
}
