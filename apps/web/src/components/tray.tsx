"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { LayoutGrid, List, Lock, LockOpen, Pin, PinOff, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import type { LocalNote } from "@/local/db";
import { capture, deleteForGood, editNote, moveToBin, restore, searchLocal } from "@/local/notes";
import { ImageError, shrinkImage } from "@/local/files";
import { Confirm } from "./confirm";
import { NoteImage } from "./note-image";
import { useStore } from "./store";

const nameOf = (n: LocalNote) => n.title || n.url || n.body_text.slice(0, 80) || (n.kind === "image" ? "Picture" : "Untitled note");

export function Tray() {
  const { db } = useStore();
  const [view, setView] = useState<"grid" | "list">("grid");
  const [inBin, setInBin] = useState(false);
  const [query, setQuery] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [picture, setPicture] = useState<File | null>(null);
  const [problem, setProblem] = useState("");
  const [said, setSaid] = useState("");
  const [deleting, setDeleting] = useState<LocalNote | null>(null);
  const all = useLiveQuery(() => db.notes.orderBy("updated_at").reverse().toArray(), [db]);
  const here = (all ?? []).filter((n) => Boolean(n.deleted_at) === inBin);
  const notes = query.trim() ? searchLocal(here, query) : [...here].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setProblem("");
    try {
      const image = picture ? await shrinkImage(picture) : undefined;
      const note = await capture(db, String(new FormData(form).get("text")), { isPrivate, ...(image ? { image } : {}) });
      if (!note) return;
      form.reset();
      setPicture(null);
      setSaid(`Saved ${nameOf(note)}`);
    } catch (error) {
      if (!(error instanceof ImageError)) throw error;
      setProblem(error.message);
    }
  }
  const submitOnEnter = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">{inBin ? "Bin" : "Tray"}</h1>
      {!inBin && (
        <form onSubmit={save} className="panel flex flex-col gap-3 p-4">
          <label htmlFor="capture" className="font-semibold">Save a thought or a link</label>
          <textarea id="capture" name="text" rows={2} required={!picture} className="field" onKeyDown={submitOnEnter}
            onPaste={(e) => { const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/")); if (file) { e.preventDefault(); setPicture(file); } }} />
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="picture">Picture (optional)</label>
            <input id="picture" type="file" accept="image/*" className="max-w-full min-h-11" key={picture ? "set" : "empty"} onChange={(e) => setPicture(e.target.files?.[0] ?? null)} />
            {picture && <p>{picture.name} is ready. <button type="button" className="underline" onClick={() => setPicture(null)}>Remove it</button></p>}
          </div>
          {problem && <p role="alert" className="text-alert">{problem}</p>}
          <div className="flex flex-wrap items-center gap-4">
            <button className="btn btn-primary">Save note</button>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="size-5" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
              Private
            </label>
          </div>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" aria-label="Search notes" placeholder="Search notes" value={query} onChange={(e) => setQuery(e.target.value)} className="field min-w-[min(12rem,100%)] flex-1" />
        <button className="icon-btn" aria-pressed={view === "list"} aria-label="Show as a list" onClick={() => setView("list")}><List size={20} aria-hidden /></button>
        <button className="icon-btn" aria-pressed={view === "grid"} aria-label="Show as a grid" onClick={() => setView("grid")}><LayoutGrid size={20} aria-hidden /></button>
        <button className="btn" onClick={() => setInBin(!inBin)}>{inBin ? "Back to the tray" : "Open the bin"}</button>
      </div>
      <p role="status" className="sr-only">{said}</p>
      {all && notes.length === 0 && (
        <p className="text-quiet">
          {query ? "No notes match. Try fewer words." : inBin ? "The bin is empty." : "Nothing here yet. Save your first thought above."}
        </p>
      )}
      <ul aria-label={inBin ? "Notes in the bin" : "Notes"} className={view === "grid" ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" : "flex flex-col gap-2"}>
        {notes.map((n) => {
          const name = nameOf(n);
          return (
            <li key={n.id} className="panel flex min-w-0 flex-col gap-2 p-4">
              <Link href={`/app/note?id=${n.id}`} className="font-semibold wrap-anywhere hover:underline">{name}</Link>
              {n.kind === "image" && <NoteImage noteId={n.id} alt="" className="max-h-48 w-full rounded-panel object-cover" />}
              {(n.is_pinned || n.is_private) && (
                <p className="text-sm text-quiet">{[n.is_pinned && "Pinned", n.is_private && "Private"].filter(Boolean).join(" · ")}</p>
              )}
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
                    <button className="icon-btn" aria-label={`${n.is_pinned ? "Unpin" : "Pin"} ${name}`} onClick={() => void editNote(db, n.id, { is_pinned: !n.is_pinned })}>
                      {n.is_pinned ? <PinOff size={18} aria-hidden /> : <Pin size={18} aria-hidden />}
                    </button>
                    <button className="icon-btn" aria-label={`Make ${name} ${n.is_private ? "not private" : "private"}`} onClick={() => void editNote(db, n.id, { is_private: !n.is_private })}>
                      {n.is_private ? <LockOpen size={18} aria-hidden /> : <Lock size={18} aria-hidden />}
                    </button>
                    <button className="icon-btn" aria-label={`Move ${name} to the bin`} onClick={() => { void moveToBin(db, n.id); setSaid(`Moved ${name} to the bin`); }}><Trash2 size={18} aria-hidden /></button>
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
          onConfirm={() => { void deleteForGood(db, deleting.id); setSaid("Note deleted for good"); }} />
      )}
    </div>
  );
}
