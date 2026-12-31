"use client";
import { findPassages, type Passage } from "@keepmarble/core";
import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { nameOf } from "@/lib/marble-of";
import { useStore } from "./store";

export interface PreparedAnswer {
  question: string;
  /** [1] points at the first source. */
  answer: string;
  sources: string[];
}
type Result = { question: string } & ({ passages: Passage[] } | { prepared: PreparedAnswer });

export function Ask({ prepared = [], onSources, first = "" }: { prepared?: readonly PreparedAnswer[]; first?: string; onSources?: (ids: string[]) => void }) {
  const { db, base } = useStore();
  // Private notes stay out of answers, even here where nothing leaves the device.
  const notes = useLiveQuery(() => db.notes.filter((n) => !n.is_private && !n.deleted_at).toArray(), [db]);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  async function ask(text: string) {
    if (!text.trim() || !notes) return;
    setQuestion(text);
    const ready = prepared.find((p) => p.question === text && p.sources.every((id) => notes.some((n) => n.id === id)));
    const passages = ready ? [] : findPassages(
      notes.map((n) => ({ id: n.id, title: nameOf(n), text: [n.body_text, n.summary].filter(Boolean).join("\n") })), text);
    setResult({ question: text, ...(ready ? { prepared: ready } : { passages }) });
    onSources?.(ready ? ready.sources : passages.map((p) => p.noteId));
    await db.meta.put({ key: "asked", value: ((await db.meta.get("asked"))?.value ?? 0) + 1 });
  }
  // A question that came with the address is asked once, when the notes are there.
  const asked = useRef(false);
  const askFirst = useEffectEvent(() => void ask(first));
  useEffect(() => {
    if (!first || asked.current || !notes?.length) return;
    asked.current = true;
    askFirst();
  }, [first, notes]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };
  const sourceLink = (id: string, text: string, look: string) => <Link href={`${base}/note?id=${id}`} className={look}>{text}</Link>;

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor="question" className="font-semibold">Ask your notes</label>
        <div className="flex gap-2">
          <input id="question" className="field min-w-0" value={question} onChange={(e) => setQuestion(e.target.value)} required autoComplete="off" />
          <button className="btn btn-primary min-h-11">Ask</button>
        </div>
      </form>
      {prepared.length > 0 && (
        <ul aria-label="Sample questions" className="flex flex-col divide-y divide-line border-y border-line">
          {prepared.map((p) => <li key={p.question}><button className="min-h-11 w-full py-2 text-left text-sm text-quiet hover:text-text" onClick={() => void ask(p.question)}>{p.question}</button></li>)}
        </ul>
      )}
      <div role="status" className="flex flex-col gap-3">
        {result && "prepared" in result && (
          <>
            <h2 className="font-semibold">{result.question}</h2>
            <p className="leading-relaxed">
              {result.prepared.answer.split(/(\[\d+\])/).map((part, i) => {
                const id = /^\[\d+\]$/.test(part) ? result.prepared.sources[Number(part.slice(1, -1)) - 1] : undefined;
                return id ? <span key={i}>{sourceLink(id, part, "cite")}</span> : part;
              })}
            </p>
            <p className="text-sm text-quiet">We wrote this sample answer in advance. No AI is used in the demo.</p>
          </>
        )}
        {result && "passages" in result && (result.passages.length ? (
          <>
            <h2 className="font-semibold">{result.passages.length === 1 ? "1 note matches" : `${result.passages.length} notes match`}</h2>
            <ol className="panel divide-y divide-line">
              {result.passages.map((p) => (
                <li key={p.noteId} className="p-4">
                  {sourceLink(p.noteId, p.title, "font-semibold hover:underline")}
                  {p.text && <p className="mt-1 text-sm wrap-anywhere text-quiet">{p.text}</p>}
                </li>
              ))}
            </ol>
          </>
        ) : <p>Your notes don’t cover this.</p>)}
      </div>
    </div>
  );
}
