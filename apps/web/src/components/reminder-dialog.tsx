"use client";
import { repeatWords, snoozeTimes, toLocal, tooLate, usualHour } from "@keepmarble/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { nameOf } from "@/lib/marble-of";
import { useNow } from "@/lib/preferences";
import { dayOf, plan } from "@/lib/time-words";
import { readWhen } from "@/lib/when";
import type { LocalNote, LocalReminder } from "@/local/db";
import { deviceZone } from "@/local/me";
import { openingHours, removeReminder, saveReminder } from "@/local/time";
import { Spin } from "./loader";
import { PushSwitch } from "./push-switch";
import { useStore } from "./store";

const repeats = ["FREQ=DAILY", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "FREQ=WEEKLY", "FREQ=MONTHLY", "FREQ=YEARLY"];

export function ReminderDialog({ note, onClose, onSaved }: { note: LocalNote; onClose: () => void; onSaved: (message: string) => void }) {
  const { db } = useStore();
  const old = useLiveQuery(async () => (await db.reminders.get(note.id)) ?? null, [db, note.id]);
  return old === undefined ? null : <Form note={note} old={old} onClose={onClose} onSaved={onSaved} />;
}

function Form({ note, old, onClose, onSaved }: { note: LocalNote; old: LocalReminder | null; onClose: () => void; onSaved: (message: string) => void }) {
  const { db, base } = useStore();
  const now = useNow();
  const dialog = useRef<HTMLDialogElement>(null);
  // An old reminder keeps its zone, so that saving it again does not move it.
  const zone = old?.timezone ?? deviceZone();
  const tomorrow = toLocal(snoozeTimes(now, zone).at(-1)!.at, zone);
  const [when, setWhen] = useState({ local_time: old?.local_time ?? tomorrow, rrule: old?.rrule ?? null });
  const [urgent, setUrgent] = useState(old?.urgent ?? false);
  const [nudge, setNudge] = useState(old?.nudge ?? false);
  const [words, setWords] = useState("");
  const [unread, setUnread] = useState(false);
  // Words that are still being read must not be saved as the time shown before them.
  const [reading, setReading] = useState(false);
  const deleteAt = useLiveQuery(async () => (await db.expiries.get(note.id))?.delete_at ?? null, [db, note.id]) ?? null;
  const smart = useLiveQuery(async () => ((await db.me.get("me"))?.smart ? usualHour(await openingHours(db)) : null), [db]) ?? null;
  useEffect(() => dialog.current?.showModal(), []);

  useEffect(() => {
    if (!words.trim()) return;
    let live = true;
    const timer = setTimeout(() => void readWhen(words, Date.now()).then((found) => {
      if (!live) return;
      setReading(false);
      setUnread(!found);
      if (found) setWhen(found);
    }, () => {
      if (!live) return;
      setReading(false);
      setUnread(true);
    }), 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [words]);

  const { at, words: exact } = plan({ ...when, timezone: zone }, now);
  const pick = (local_time: string) => { setWhen({ local_time, rrule: null }); setWords(""); setReading(false); setUnread(false); };
  const chips = [
    ...snoozeTimes(now, zone).slice(1).map((s) => ({ label: s.label, local: toLocal(s.at, zone) })),
    ...(smart !== null && smart !== 9 ? [{ label: `Tomorrow at ${smart}:00, when you are usually here`, local: `${tomorrow.slice(0, 10)}T${String(smart).padStart(2, "0")}:00` }] : []),
  ];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (at === null || unread || reading) return;
    void saveReminder(db, note.id, { ...when, timezone: zone, urgent, nudge }).then(() => onSaved(`Reminder set for ${dayOf(new Date(at).toISOString())}`));
    dialog.current?.close();
  };
  return (
    <dialog ref={dialog} aria-labelledby="remind-title" onClose={onClose} className="panel m-auto w-[min(32rem,calc(100vw-2rem))] p-6 text-text shadow-2xl backdrop:bg-black/50">
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div><h2 id="remind-title" className="text-2xl">Remind me</h2><p className="mt-1 truncate text-quiet">{nameOf(note)}</p></div>
        <div className="flex flex-col gap-2">
          <label htmlFor="remind-words" className="font-semibold">When? Say it your way</label>
          <input id="remind-words" className="field" autoComplete="off" placeholder="friday at 5, or every weekday at 8:30" value={words} aria-describedby="remind-exact"
            onChange={(e) => { const some = Boolean(e.target.value.trim()); setWords(e.target.value); setReading(some); if (!some) setUnread(false); }} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
          <div className="flex flex-wrap gap-2">{chips.map((c) => <button key={c.label} type="button" className="btn" onClick={() => pick(c.local)}>{c.label}</button>)}</div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2"><label htmlFor="remind-at" className="font-semibold">Date and time</label>
            <input id="remind-at" type="datetime-local" className="field" value={when.local_time} onChange={(e) => { setWhen({ ...when, local_time: e.target.value }); setWords(""); setReading(false); setUnread(false); }} /></div>
          <div className="flex flex-col gap-2"><label htmlFor="remind-repeat" className="font-semibold">Repeat</label>
            <select id="remind-repeat" className="field" value={when.rrule ?? ""} onChange={(e) => setWhen({ ...when, rrule: e.target.value || null })}>
              <option value="">Never</option>
              {[...repeats, ...(when.rrule && !repeats.includes(when.rrule) ? [when.rrule] : [])].map((r) => <option key={r} value={r}>{repeatWords(r).replace(/^e/, "E")}</option>)}
            </select></div>
        </div>
        <div id="remind-exact" role="status" className="rounded-control bg-surface px-4 py-3">
          <p className="flex items-center gap-2.5 font-medium">{reading && <Spin />}{unread ? "I can’t read that as a time. Try “tomorrow at 8”, or use the date below the words." : exact}</p>
          {!unread && tooLate(at, deleteAt ? Date.parse(deleteAt) : null) && <p className="mt-1 text-alert">This note will be deleted on {dayOf(deleteAt!)}, before the reminder.</p>}
          {note.is_private && <p className="mt-1 text-sm text-quiet">This note is private, so the notification says only “You have a reminder”.</p>}
        </div>
        <div className="flex flex-col gap-3">
          <Tick checked={urgent} onChange={setUrgent} label="Urgent" text="Notify me even in quiet hours." />
          <Tick checked={nudge} onChange={setNudge} label="Ask again" text="Up to three times, an hour apart, until I answer." />
        </div>
        {base === "/app" && <div className="border-t border-line pt-4"><PushSwitch /></div>}
        <div className="flex flex-wrap justify-end gap-2">
          {old && <button type="button" className="btn btn-danger mr-auto" onClick={() => { void removeReminder(db, note.id); onSaved("Reminder removed"); dialog.current?.close(); }}>Remove reminder</button>}
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="btn btn-primary" disabled={at === null || unread || reading}>Save reminder</button>
        </div>
      </form>
    </dialog>
  );
}

export function Tick({ checked, onChange, label, text }: { checked: boolean; onChange: (on: boolean) => void; label: string; text: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" className="mt-0.5 size-5 flex-none" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="font-semibold">{label}.</span> <span className="text-quiet">{text}</span></span>
    </label>
  );
}
