"use client";
import { ImagePlus, Lock, LockOpen } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { nameOf } from "@/lib/marble-of";
import { ImageError, shrinkImage } from "@/local/files";
import { capture } from "@/local/notes";
import { useStore } from "./store";

export function Capture({ onSaved }: { onSaved: (message: string) => void }) {
  const { db } = useStore();
  const [isPrivate, setIsPrivate] = useState(false);
  const [picture, setPicture] = useState<File | null>(null);
  const [problem, setProblem] = useState("");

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
      onSaved(`Saved ${nameOf(note)}`);
    } catch (error) {
      if (!(error instanceof ImageError)) throw error;
      setProblem(error.message);
    }
  }
  const submitOnEnter = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
  };
  return (
    <form onSubmit={save} className="panel focus-within:border-edge">
      <label htmlFor="capture" className="sr-only">Save a thought or a link</label>
      <textarea id="capture" name="text" rows={2} required={!picture} placeholder="Write a thought or paste a link"
        className="block w-full resize-none rounded-t-panel bg-transparent px-4 pt-3.5 pb-2 placeholder:text-quiet placeholder:opacity-100 field-sizing-content" onKeyDown={submitOnEnter}
        onPaste={(e) => {
          const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
          if (file) {
            e.preventDefault();
            setPicture(file);
          }
        }} />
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
