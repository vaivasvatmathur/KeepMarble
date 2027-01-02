"use client";
import { ImagePlus, Lock, LockOpen } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { afterSaving, weekBounds } from "@/lib/kind-words";
import { ImageError, shrinkImage } from "@/local/files";
import { capture } from "@/local/notes";
import { readCapture } from "@keepmarble/core";
import { readLink } from "@/lib/links";
import { LinkCard } from "./site-logo";
import { useStore } from "./store";

/** With a heading, the question becomes the note's title. */
export function Capture({ onSaved, heading }: { onSaved: (message: string) => void; heading?: string }) {
  const { db } = useStore();
  const [isPrivate, setIsPrivate] = useState(false);
  const [picture, setPicture] = useState<File | null>(null);
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const link = url ? readLink(url) : null;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setProblem("");
    try {
      const image = picture ? await shrinkImage(picture) : undefined;
      const words = String(new FormData(form).get("text"));
      const note = await capture(db, heading && words.trim() ? `${heading}\n${words}` : words, { isPrivate, ...(image ? { image } : {}) });
      if (!note) return;
      form.reset();
      setPicture(null);
      setUrl(null);
      const start = weekBounds(Date.now())[0]!;
      const kept = await db.notes.filter((n) => !n.deleted_at).toArray();
      onSaved(afterSaving(kept.length, kept.filter((n) => Date.parse(n.created_at) >= start).length));
    } catch (error) {
      if (!(error instanceof ImageError)) throw error;
      setProblem(error.message);
    }
  }
  const submitOnEnter = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
  };
  return (
    <form data-spot data-drop={over || undefined} onSubmit={save}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => {
        setOver(false);
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        const file = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
        setProblem(file ? "" : "Only pictures can be dropped here.");
        if (file) setPicture(file);
      }}
      className="capture panel flex flex-col focus-within:border-edge">
      <label htmlFor="capture" className="sr-only">{heading ? "Your answer" : "Save a thought or a link"}</label>
      <textarea id="capture" name="text" rows={2} required={!picture} placeholder={over ? "Drop the picture here" : heading ? "A few words are enough" : "Write a thought or paste a link"}
        className="block w-full flex-1 resize-none rounded-t-panel bg-transparent px-4 pt-3.5 pb-2 placeholder:text-quiet placeholder:opacity-100 field-sizing-content" onKeyDown={submitOnEnter}
        onChange={(e) => setUrl(heading ? null : readCapture(e.target.value)?.url ?? null)}
        onPaste={(e) => {
          const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
          if (file) {
            e.preventDefault();
            setPicture(file);
          }
        }} />
      <div role="status">{link && <LinkCard link={link} note={isPrivate ? "Private, so we will not visit it" : "We will add its title when you are online"} />}</div>
      <div className="flex flex-wrap items-center gap-1 px-2 pb-2">
        <label className="icon-btn cursor-pointer gap-2 px-2.5 text-sm has-focus-visible:outline-2 has-focus-visible:outline-(--focus)">
          <ImagePlus size={18} strokeWidth={1.75} aria-hidden /><span>Picture<span className="sr-only"> (optional)</span></span>
          <input type="file" accept="image/*" className="sr-only" key={picture ? "set" : "empty"} onChange={(e) => setPicture(e.target.files?.[0] ?? null)} />
        </label>
        <label className="icon-btn cursor-pointer gap-2 px-2.5 text-sm has-checked:bg-surface has-checked:font-medium has-checked:text-text has-focus-visible:outline-2 has-focus-visible:outline-(--focus)">
          {isPrivate ? <Lock size={18} strokeWidth={1.75} aria-hidden /> : <LockOpen size={18} strokeWidth={1.75} aria-hidden />}Private
          <input type="checkbox" className="sr-only" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
        </label>
        <button className="btn btn-primary ml-auto">Save note</button>
      </div>
      {picture && <p className="border-t border-line px-4 py-2 text-sm wrap-anywhere">{picture.name} is ready. <button type="button" className="underline" onClick={() => setPicture(null)}>Remove it</button></p>}
      {problem && <p role="alert" className="border-t border-line px-4 py-2 text-alert">{problem}</p>}
    </form>
  );
}
