"use client";
import { worthAnotherLook } from "@keepmarble/core";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { dayNumber, greeting, promptFor, weekBounds, weekLine } from "@/lib/kind-words";
import { nameOf } from "@/lib/marble-of";
import { useNow } from "@/lib/preferences";
import type { LocalNote } from "@/local/db";
import { editNote, moveToBin, restore } from "@/local/notes";
import { notesWithTopics } from "@/local/topics";
import { TopicDot } from "./brand";
import { Capture } from "./capture";
import { Loader } from "./loader";
import { useStore } from "./store";
import { Toast, useToast } from "./toast";
import { Week } from "./week";

const ago = (iso: string, now: number) => {
  const days = Math.round((now - Date.parse(iso)) / 86_400_000);
  return days < 60 ? `${days} days ago` : days < 730 ? `${Math.round(days / 30)} months ago` : `${Math.round(days / 365)} years ago`;
};
const date = new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long" });

export function Today() {
  const { db, base } = useStore();
  const now = useNow();
  const toast = useToast();
  const [skipped, setSkipped] = useState(0);
  const all = useLiveQuery(() => notesWithTopics(db), [db]);
  const name = useLiveQuery(async () => (await db.me.get("me"))?.name ?? "", [db]) ?? "";
  const { days, week, old, recent, total } = useMemo(() => {
    const notes = (all ?? []).filter((n) => !n.deleted_at);
    const bounds = weekBounds(now);
    const perDay = bounds.slice(0, 7).map((at, i) => ({
      at, colours: notes.filter((n) => Date.parse(n.created_at) >= at && Date.parse(n.created_at) < bounds[i + 1]!).map((n) => n.marks?.topic?.colour ?? null),
    }));
    return {
      days: perDay, week: perDay.reduce((n, d) => n + d.colours.length, 0), total: notes.length,
      old: worthAnotherLook(notes, now, dayNumber(now) + skipped),
      recent: notes.toSorted((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 4),
    };
  }, [all, now, skipped]);
  const prompt = promptFor(dayNumber(now));
  const href = (n: LocalNote) => `${base}/note?id=${n.id}`;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
      <header>
        <p className="text-quiet">{date.format(now)}</p>
        <h1 className="screen-title mt-1">{greeting(now, name)}</h1>
      </header>
      <section aria-labelledby="prompt" className="flex flex-col gap-3">
        <h2 id="prompt" className="text-2xl md:text-3xl">{prompt}</h2>
        <Capture heading={prompt} onSaved={toast.show} />
      </section>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="week" className="slab gap-6">
          <div><h2 id="week" className="text-2xl">Your week</h2>{all && <p className="mt-0.5 text-quiet">{weekLine(total, week)}</p>}</div>
          <Week days={days} />
        </section>
        <section aria-labelledby="look" className="slab gap-4">
          <h2 id="look" className="text-2xl">Worth another look</h2>
          {old ? (
            <>
              <div className="flex-1">
                <p className="flex items-center gap-2 text-sm text-quiet"><TopicDot colour={old.marks?.topic?.colour} />Last touched {ago(old.updated_at, now)}</p>
                <p className="display mt-2 text-2xl wrap-anywhere"><Link href={href(old)} className="hover:underline">{nameOf(old)}</Link></p>
                <p className="mt-1 line-clamp-4 wrap-anywhere text-quiet">{old.summary || old.body_text}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-primary" onClick={() => { void editNote(db, old.id, {}); toast.show(`${nameOf(old)} stays`); }}>Still useful</button>
                <button className="btn" onClick={() => { void moveToBin(db, old.id); toast.show(`Moved ${nameOf(old)} to the bin`, () => void restore(db, old.id)); }}>Let it go</button>
                <button className="btn border-transparent" onClick={() => setSkipped(skipped + 1)}>Show another</button>
              </div>
            </>
          ) : !all ? <Loader>Looking through your notes…</Loader> : <p className="text-quiet">Each day, one note you haven’t touched for two weeks comes back here. You can keep it or let it go.</p>}
        </section>
      </div>
      {recent.length > 0 && (
        <section aria-labelledby="recent">
          <h2 id="recent" className="mb-3 text-2xl">Pick up where you left off</h2>
          <ul className="panel divide-y divide-line overflow-hidden">
            {recent.map((n) => (
              <li key={n.id}><Link href={href(n)} className="go">
                <TopicDot colour={n.marks?.topic?.colour} /><span className="min-w-0 truncate font-medium">{nameOf(n)}</span><ArrowRight size={17} aria-hidden />
              </Link></li>
            ))}
          </ul>
        </section>
      )}
      <Toast {...toast} />
    </div>
  );
}
