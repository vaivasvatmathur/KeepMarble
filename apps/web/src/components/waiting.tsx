"use client";
import { snoozeTimes } from "@keepmarble/core";
import { useLiveQuery } from "dexie-react-hooks";
import { AlarmClock, Hourglass } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { nameOf } from "@/lib/marble-of";
import { dayOf, shortTime } from "@/lib/time-words";
import type { LocalNote } from "@/local/db";
import { deviceZone } from "@/local/me";
import { answerReminder, extendExpiry, setExpiry, waitingNow, type Waiting as Item } from "@/local/time";
import { ReminderDialog } from "./reminder-dialog";
import { useStore } from "./store";
import { Toast, useToast } from "./toast";

const MINUTE = 60_000;
/** The inbox: reminders to answer and notes about to be deleted. It works with no connection and no notifications. */
export function Waiting({ most }: { most: number }) {
  const { db } = useStore();
  const toast = useToast();
  const [now, setNow] = useState(() => Date.now());
  const [choosing, setChoosing] = useState<LocalNote | null>(null);
  const found = useLiveQuery(async () => {
    const times = (await db.reminders.toArray()).flatMap((r) => [r.next_at, r.snooze_at]).map((t) => (t ? Date.parse(t) : 0)).filter((t) => t > now);
    return { items: await waitingNow(db, now), next: Math.min(...times) };
  }, [db, now]);
  const next = found?.next ?? Infinity;
  useEffect(() => {
    // Wakes when the next one is due, and each minute in case the computer slept.
    const timer = setTimeout(() => setNow(Date.now()), Math.min(MINUTE, Math.max(50, next - Date.now() + 20)));
    return () => clearTimeout(timer);
  }, [now, next]);
  const items = found?.items ?? [];

  const done = (i: Item) => { void answerReminder(db, i.reminder!, null, Date.now()); toast.show(`Done: ${nameOf(i.note)}`); };
  const later = (i: Item, label: string, at: number) => { void answerReminder(db, i.reminder!, at, Date.now()); toast.show(`Back ${label === "10 minutes" ? "in 10 minutes" : label.toLowerCase()}`); };
  return (
    <>
      <p role="status" className="sr-only">{items.length ? `${items.length} ${items.length === 1 ? "thing is" : "things are"} waiting for you` : ""}</p>
      {items.length > 0 && (
        <section aria-label="Waiting for you" className="mx-4 mt-6 flex flex-col gap-2 md:mx-8">
          {items.slice(0, most).map((i) => {
            const name = nameOf(i.note), Icon = i.reminder ? AlarmClock : Hourglass;
            return (
              <article key={`${i.note.id}${i.reminder ? "r" : "e"}`} aria-label={name} className="panel flex flex-wrap items-center gap-x-4 gap-y-3 border-edge px-4 py-3">
                <Icon size={20} strokeWidth={1.75} aria-hidden className="flex-none" />
                <div className="min-w-0 flex-1 basis-56">
                  <Link href={`/app/note?id=${i.note.id}`} className="font-semibold wrap-anywhere hover:underline">{name}</Link>
                  <p className="text-sm text-quiet">{i.reminder ? `Due ${shortTime(i.at)}` : `Will be deleted ${i.expiry!.permanent ? "for good " : ""}on ${dayOf(i.expiry!.delete_at!)}`}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {i.reminder ? (
                    <>
                      <button className="btn btn-primary" onClick={() => done(i)}>Done</button>
                      {snoozeTimes(now, deviceZone()).map((s) => <button key={s.label} className="btn" aria-label={`Remind me again: ${s.label}`} onClick={() => later(i, s.label, s.label === "10 minutes" ? Date.now() + 10 * MINUTE : s.at)}>{s.label}</button>)}
                      <button className="btn" onClick={() => setChoosing(i.note)}>Choose…</button>
                    </>
                  ) : (
                    <>
                      <button className="btn btn-primary" onClick={() => { void setExpiry(db, i.note.id, null); toast.show(`${name} stays`); }}>Keep it</button>
                      <button className="btn" onClick={() => { void extendExpiry(db, i.expiry!, 7); toast.show(`${name} stays another week`); }}>One more week</button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
          {items.length > most && <p className="text-sm"><Link href="/app/today" className="underline">See {items.length - most} more in Today</Link></p>}
        </section>
      )}
      {choosing && <ReminderDialog note={choosing} onClose={() => setChoosing(null)} onSaved={toast.show} />}
      <Toast {...toast} />
    </>
  );
}
