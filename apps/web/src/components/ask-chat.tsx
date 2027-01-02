"use client";
import { suggestQuery } from "@keepmarble/ai/query";
import { findPassages } from "@keepmarble/core";
import { glass } from "@keepmarble/ui";
import { useLiveQuery } from "dexie-react-hooks";
import { Globe } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { emptyPart, readPart, type NoteSource, type Outcome, type Part, type WebSource } from "@/lib/ask-stream";
import { nameOf } from "@/lib/marble-of";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { capture } from "@/local/notes";
import { notesWithTopics } from "@/local/topics";
import { TopicDot } from "./brand";
import { Loader, Spin } from "./loader";
import { useStore } from "./store";

interface Turn { key: string; question: string; notes: Part<NoteSource>; web: Part<WebSource> | null }

/** Why there is no written answer. The passages below still help. */
const reasons: Partial<Record<Outcome, string>> = {
  no_model: "No AI model is available right now. These parts of your notes match.",
  limit: "You have used today’s AI answers. These parts of your notes match.",
  matched: "These parts of your notes match.",
  busy: "That was a lot of questions at once. Wait a minute, then ask again.",
  failed: "The answer did not arrive. These parts of your notes match.",
  cut_off: "The answer stopped early. Ask again for a full one.",
};

export function AskChat() {
  const { db } = useStore();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [said, setSaid] = useState("");
  const [reload, setReload] = useState(0);
  const busy = turns.some((t) => t.notes.outcome === null || (t.web && t.web.outcome === null));

  const update = (key: string, change: (t: Turn) => Turn) => setTurns((all) => all.map((t) => (t.key === key ? change(t) : t)));

  async function ask(text: string) {
    if (!text.trim() || busy) return;
    const key = crypto.randomUUID();
    setTurns((all) => [...all, { key, question: text, notes: emptyPart, web: null }]);
    setQuestion("");
    setSaid("Looking in your notes");
    let part = await readPart<NoteSource>("/api/ask", { question: text, chatId }, (p) => update(key, (t) => ({ ...t, notes: p.outcome ? { ...p, outcome: null } : p })));
    // Offline, or a note that has not synced yet: this device can still match words.
    if ((part.outcome === "failed" || part.outcome === "not_covered") && !part.text && !part.sources.length) {
      const notes = await db.notes.filter((n) => !n.is_private && !n.deleted_at).toArray();
      const local = findPassages(notes.map((n) => ({ id: n.id, title: nameOf(n), text: [n.body_text, n.summary].filter(Boolean).join("\n") })), text);
      part = { ...part, outcome: local.length && part.outcome === "not_covered" ? "matched" : part.outcome, sources: local.map((p, i) => ({ number: i + 1, noteId: p.noteId, title: p.title, text: p.text })) };
    }
    update(key, (t) => ({ ...t, notes: part }));
    if (part.chatId) setChatId(part.chatId);
    setSaid(part.outcome === "answered" ? "Answer ready" : "Done");
    setReload((n) => n + 1);
    await db.meta.put({ key: "asked", value: ((await db.meta.get("asked"))?.value ?? 0) + 1 });
  }
  const searchWeb = (turn: Turn, query: string) => {
    update(turn.key, (t) => ({ ...t, web: emptyPart }));
    void readPart<WebSource>("/api/web", { query, messageId: turn.notes.messageId }, (web) => update(turn.key, (t) => ({ ...t, web })));
  };
  async function keep({ question: q, notes: n, web }: Turn) {
    const plain = (text: string) => text.replace(/ ?\[\d+\]/g, "");
    const parts = [q, plain(n.text), ...(web?.text ? ["", "From the web:", plain(web.text), ...web.sources.filter((s) => web.cited.includes(s.number)).map((s) => s.url)] : [])];
    await capture(db, parts.join("\n"), { isPrivate: false });
    setSaid("Saved as a note");
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };
  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor="question" className="font-semibold">Ask your notes</label>
        <div className="flex gap-2">
          <input id="question" className="field min-w-0" value={question} maxLength={500} onChange={(e) => setQuestion(e.target.value)} required autoComplete="off" />
          <button className="btn btn-primary min-h-11" disabled={busy}>Ask</button>
        </div>
      </form>
      <p role="status" className="sr-only">{said}</p>
      {turns.length === 0 && <Starters onAsk={(q) => void ask(q)} />}
      {turns.toReversed().map((turn, i) => (
        <Answer key={turn.key} turn={turn} latest={i === 0} onAsk={(q) => void ask(q)} onWeb={(q) => searchWeb(turn, q)} onKeep={() => void keep(turn)} />
      ))}
      {turns.length > 0 && <button className="btn self-start" disabled={busy} onClick={() => { setTurns([]); setChatId(null); }}>Start a new thread</button>}
      <Earlier reload={reload} hidden={chatId} onOpen={(id, loaded) => { setChatId(id); setTurns(loaded); }} />
    </div>
  );
}

/** A first question for each of the fullest topics. Private notes do not count, because Ask never reads them. */
function Starters({ onAsk }: { onAsk: (question: string) => void }) {
  const { db } = useStore();
  const topics = useLiveQuery(async () => {
    const counts = new Map<string, { colour: keyof typeof glass; count: number }>();
    for (const n of await notesWithTopics(db)) if (n.marks?.topic && !n.deleted_at && !n.is_private) counts.set(n.marks.topic.name, { colour: n.marks.topic.colour, count: (counts.get(n.marks.topic.name)?.count ?? 0) + 1 });
    return [...counts].sort(([, a], [, b]) => b.count - a.count).slice(0, 4);
  }, [db]);
  if (!topics?.length) return null;
  return (
    <section aria-labelledby="starters">
      <h2 id="starters" className="mb-3 text-2xl">Not sure where to start?</h2>
      <ul className="flex flex-wrap gap-2">
        {topics.map(([name, { colour }]) => <li key={name}><button className="chip border-line! bg-raised" style={{ "--tile": glass[colour] } as CSSProperties} onClick={() => onAsk(`What have I kept about ${name}?`)}><TopicDot colour={colour} />What have I kept about {name}?</button></li>)}
      </ul>
    </section>
  );
}

/** Model text is shown as plain text. Only the numbers become links. */
function Cited({ text, links }: { text: string; links: Map<number, ReactNode> }) {
  return <p className="leading-relaxed wrap-anywhere whitespace-pre-wrap">{text.split(/(\[\d+\])/).map((bit, i) => {
    const n = /^\[(\d+)\]$/.exec(bit)?.[1];
    return n && links.has(Number(n)) ? <span key={i}>{links.get(Number(n))}</span> : bit;
  })}</p>;
}

function Answer({ turn, latest, onAsk, onWeb, onKeep }: { turn: Turn; latest: boolean; onAsk: (q: string) => void; onWeb: (query: string) => void; onKeep: () => void }) {
  const { notes, web, question } = turn;
  const [kept, setKept] = useState(false);
  const waiting = notes.outcome === null;
  const answered = notes.outcome === "answered" || notes.outcome === "cut_off";
  const shown = answered && notes.cited.length ? notes.sources.filter((s) => notes.cited.includes(s.number)) : notes.outcome === "not_covered" ? [] : notes.sources;
  const href = (s: NoteSource) => `/app/note?id=${s.noteId}`;
  return (
    <article aria-label={question} className="flex flex-col gap-4 border-t border-line pt-6">
      <h2 className="text-2xl">{question}</h2>
      {waiting && !notes.text && <Loader>Looking in your notes…</Loader>}
      {notes.text && <Cited text={notes.text} links={new Map(notes.sources.map((s) => [s.number, <Link key={s.number} href={href(s)} aria-label={`Source ${s.number}: ${s.title || "Untitled note"}`} className="cite">{s.number}</Link>]))} />}
      {notes.outcome === "not_covered" && <p>Your notes don’t cover this.</p>}
      {notes.outcome && reasons[notes.outcome] && <p className="text-quiet">{notes.outcome === "failed" && !shown.length ? "The answer did not arrive. Check your connection, then ask again." : reasons[notes.outcome]}</p>}
      {!waiting && shown.length > 0 && (
        <section aria-label="From your notes">
          <h3 className="mb-2 text-sm text-quiet">{answered ? "From your notes" : shown.length === 1 ? "1 note matches" : `${new Set(shown.map((s) => s.noteId)).size} notes match`}</h3>
          <ol className="panel divide-y divide-line">
            {shown.map((s) => (
              <li key={s.number} className="flex gap-3 p-4">
                <span aria-hidden className="cite">{s.number}</span>
                <div className="min-w-0"><Link href={href(s)} className="font-semibold wrap-anywhere hover:underline">{s.title || "Untitled note"}</Link>
                  {s.text && <p className="line-clamp-3 text-sm wrap-anywhere text-quiet">{s.text}</p>}</div>
              </li>
            ))}
          </ol>
        </section>
      )}
      {!waiting && !web && <WebQuery question={question} onSearch={onWeb} />}
      {web && <WebAnswer web={web} />}
      {!waiting && notes.text && <button className="btn self-start" disabled={kept} onClick={() => { setKept(true); onKeep(); }}>{kept ? "Saved" : "Save as note"}</button>}
      {latest && notes.followUps.length > 0 && (
        <section aria-label="Follow-up questions">
          <h3 className="mb-1 text-sm text-quiet">Ask next</h3>
          <ul className="divide-y divide-line border-y border-line">
            {notes.followUps.map((q) => <li key={q}><button className="min-h-11 w-full py-2 text-left hover:underline" onClick={() => onAsk(q)}>{q}</button></li>)}
          </ul>
        </section>
      )}
    </article>
  );
}

function WebQuery({ question, onSearch }: { question: string; onSearch: (query: string) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(() => suggestQuery(question));
  if (!open) return <button className="btn self-start" onClick={() => setOpen(true)}><Globe size={16} aria-hidden />Continue on the web</button>;
  return (
    <form className="panel flex flex-col gap-2 p-4" onSubmit={(e) => { e.preventDefault(); onSearch(query); }}>
      <label htmlFor={id} className="font-semibold">Search the web for</label>
      <div className="flex gap-2">
        <input id={id} autoFocus required maxLength={200} className="field min-w-0" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn btn-primary min-h-11">Search</button>
      </div>
      <p className="text-sm text-quiet">Only these words are sent. Your notes are not.</p>
    </form>
  );
}

function WebAnswer({ web }: { web: Part<WebSource> }) {
  const link = (s: WebSource, text: ReactNode, look: string, label?: string) => <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className={look} aria-label={label}>{text}</a>;
  return (
    <section aria-label="From the web" className="flex flex-col gap-3 rounded-panel border border-edge p-4">
      <h3 className="flex items-center gap-2 font-semibold"><Globe size={16} aria-hidden />From the web</h3>
      {web.outcome === null && !web.text && <Loader>Searching the web…</Loader>}
      {web.text && <Cited text={web.text} links={new Map(web.sources.map((s) => [s.number, link(s, s.number, "cite", `Web source ${s.number}: ${s.title}`)]))} />}
      {web.outcome === "no_search" && <p>Web search is not set up on this server.</p>}
      {web.outcome === "limit" && <p>You have used today’s web lookups. They start again at midnight UTC.</p>}
      {web.outcome === "busy" && <p>That was a lot of searches at once. Wait a minute, then try again.</p>}
      {web.outcome === "failed" && <p>The web search did not finish. Try again later.</p>}
      {web.outcome === "not_covered" && <p>These pages did not answer it.</p>}
      {web.sources.length > 0 && web.outcome !== null && (
        <ol className="flex flex-col gap-2 text-sm">
          {web.sources.map((s) => <li key={s.number} className="flex gap-2"><span aria-hidden>{s.number}.</span><span className="min-w-0 wrap-anywhere">{link(s, s.title, "underline")} <span className="text-quiet">{new URL(s.url).hostname}</span></span></li>)}
        </ol>
      )}
    </section>
  );
}

interface SavedMessage { id: string; role: string; content: string; web_content: string | null; redacted_at: string | null; citations: { number: number; source: string; note_id: string | null; url: string | null; quote: string; notes: { title: string } | null }[] }

/** Earlier threads, from the server. */
function Earlier({ reload, hidden, onOpen }: { reload: number; hidden: string | null; onOpen: (id: string, turns: Turn[]) => void }) {
  const [chats, setChats] = useState<{ id: string; title: string }[]>([]);
  const [opening, setOpening] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void supabaseBrowser().from("chats").select("id, title").order("created_at", { ascending: false }).limit(10).then(({ data }) => { if (live && data) setChats(data); });
    return () => { live = false; };
  }, [reload]);
  async function open(id: string) {
    setOpening(id);
    const { data } = await supabaseBrowser().from("messages").select("id, role, content, web_content, redacted_at, citations(number, source, note_id, url, quote, notes(title))").eq("chat_id", id).order("created_at");
    setOpening(null);
    const all = (data ?? []) as unknown as SavedMessage[];
    onOpen(id, all.flatMap((m, i) => {
      if (m.role !== "assistant") return [];
      const marks = (text: string | null) => [...new Set([...(text ?? "").matchAll(/\[(\d+)\]/g)].map((x) => Number(x[1])))];
      const from = (source: string) => m.citations.filter((c) => c.source === source).sort((a, b) => a.number - b.number);
      return [{
        key: m.id, question: all[i - 1]?.content ?? "",
        notes: { ...emptyPart, text: m.redacted_at ? "This answer was cleared because a note it used was deleted or made private." : m.content, outcome: "answered" as const, messageId: m.id, chatId: id, cited: marks(m.content),
          sources: from("note").map((c) => ({ number: c.number, noteId: c.note_id!, title: c.notes?.title ?? "", text: c.quote })) },
        web: m.web_content ? { ...emptyPart, text: m.web_content, outcome: "answered" as const, cited: marks(m.web_content), sources: from("web").map((c) => ({ number: c.number, url: c.url!, title: c.quote, text: "" })) } : null,
      }];
    }));
  }
  const list = chats.filter((c) => c.id !== hidden);
  if (!list.length) return null;
  return (
    <section aria-labelledby="earlier" className="border-t border-line pt-6">
      <h2 id="earlier" className="font-sans mb-1 text-sm text-quiet font-semibold">Earlier threads</h2>
      <ul className="divide-y divide-line">{list.map((c) => <li key={c.id}><button className="flex min-h-11 w-full items-center gap-3 py-2 text-left wrap-anywhere hover:underline" disabled={opening !== null} onClick={() => void open(c.id)}>{opening === c.id && <Spin />}{c.title}</button></li>)}</ul>
    </section>
  );
}
