"use client";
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
    <form onSubmit={save} className="panel flex flex-col gap-3 p-4">
      <label htmlFor="capture" className="font-semibold">Save a thought or a link</label>
      <textarea id="capture" name="text" rows={2} required={!picture} className="field" onKeyDown={submitOnEnter}
        onPaste={(e) => {
          const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
          if (file) {
            e.preventDefault();
            setPicture(file);
          }
        }} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <button className="btn btn-primary">Save note</button>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-5" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
          Private
        </label>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
          <label htmlFor="picture">Picture (optional)</label>
          <input id="picture" type="file" accept="image/*" className="min-h-11 min-w-0 max-w-full py-2" key={picture ? "set" : "empty"} onChange={(e) => setPicture(e.target.files?.[0] ?? null)} />
          {picture && <p>{picture.name} is ready. <button type="button" className="underline" onClick={() => setPicture(null)}>Remove it</button></p>}
        </div>
      </div>
      {problem && <p role="alert" className="text-alert">{problem}</p>}
    </form>
  );
}
