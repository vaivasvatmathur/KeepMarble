"use client";
import { toLocal, tooLate } from "@keepmarble/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { nameOf } from "@/lib/marble-of";
import { useNow } from "@/lib/preferences";
import { dayOf } from "@/lib/time-words";
import type { LocalExpiry, LocalNote, LocalReminder } from "@/local/db";
import { deviceZone } from "@/local/me";
import { dueAt, setExpiry, type ExpiryInput } from "@/local/time";
import { Confirm } from "./confirm";
import { Tick } from "./reminder-dialog";
import { useStore } from "./store";

const DAY = 86_400_000;
type Mode = LocalExpiry["mode"] | "never";

export function ExpiryDialog({ note, onClose, onSaved }: { note: LocalNote; onClose: () => void; onSaved: (message: string) => void }) {
  const { db } = useStore();
  const found = useLiveQuery(async () => ({ old: await db.expiries.get(note.id), reminder: await db.reminders.get(note.id) }), [db, note.id]);
  return found ? <Form note={note} {...found} onClose={onClose} onSaved={onSaved} /> : null;
}

function Form({ note, old, reminder, onClose, onSaved }: { note: LocalNote; old: LocalExpiry | undefined; reminder: LocalReminder | undefined; onClose: () => void; onSaved: (message: string) => void }) {
  const { db } = useStore();
  const now = useNow(), zone = deviceZone();
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>(old?.mode ?? "on_date");
  const [date, setDate] = useState(toLocal(old?.mode === "on_date" && old.delete_at ? Date.parse(old.delete_at) : now + 30 * DAY, zone).slice(0, 10));
  const [days, setDays] = useState(String(old?.unused_days ?? 90));
  const [permanent, setPermanent] = useState(old?.permanent ?? false);
  const [asking, setAsking] = useState(false);
  useEffect(() => dialog.current?.showModal(), []);

  // Noon tomorrow at the earliest, so there is always a day of notice.
  const at = new Date(`${date}T12:00`).getTime(), count = Number(days);
  const input: ExpiryInput | null = mode === "never" ? null : mode === "on_date" ? { mode, delete_at: new Date(at || now).toISOString(), permanent }
    : mode === "unused_for" ? { mode, days: count, permanent } : { mode, permanent };
  const problem = mode === "on_date" && !(at > now + DAY) ? "Choose a date at least a day from now, so there is time to warn you."
    : mode === "unused_for" && !(Number.isInteger(count) && count >= 2 && count <= 3650) ? "Choose between 2 and 3650 days."
    : mode === "after_done" && !reminder ? "This note has no reminder yet. The rule waits until you set one and mark it done." : "";
  const stops = problem !== "" && mode !== "after_done";
  const goes = mode === "on_date" ? at : mode === "unused_for" ? now + count * DAY : null;
  const next = reminder ? dueAt(reminder) : null;
  const save = () => {
    void setExpiry(db, note.id, input).then(() => onSaved(input ? "Deletion rule saved" : "This note stays"));
    dialog.current?.close();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (stops) return;
    if (input?.permanent && !old?.permanent) setAsking(true);
    else save();
  };
  const choice = (value: Mode, label: string, more?: ReactNode) => (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
      <label className="flex min-h-6 cursor-pointer items-center gap-3 font-medium"><input type="radio" name="expiry" className="size-5" checked={mode === value} onChange={() => setMode(value)} />{label}</label>
      {mode === value && more}
    </div>
  );
  return (
    <dialog ref={dialog} aria-labelledby="expiry-title" onClose={(e) => { if (e.target === dialog.current) onClose(); }} className="panel m-auto w-[min(32rem,calc(100vw-2rem))] p-6 text-text shadow-2xl backdrop:bg-black/50">
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div><h2 id="expiry-title" className="text-2xl">When should this note go?</h2><p className="mt-1 truncate text-quiet">{nameOf(note)}</p></div>
        <fieldset className="divide-y divide-line border-y border-line">
          <legend className="sr-only">Deletion rule</legend>
          {choice("never", "Never. Keep it")}
          {choice("on_date", "On a date", <input type="date" aria-label="Deletion date" className="field w-auto!" value={date} min={toLocal(now + DAY, zone).slice(0, 10)} onChange={(e) => setDate(e.target.value)} />)}
          {choice("after_done", "A day after its reminder is done")}
          {choice("unused_for", "When I have not opened it for", <span className="flex items-center gap-2"><input type="number" aria-label="Days without opening" min={2} max={3650} className="field w-24!" value={days} onChange={(e) => setDays(e.target.value)} />days</span>)}
        </fieldset>
        {mode !== "never" && <Tick checked={permanent} onChange={setPermanent} label="Delete for good" text="Skip the bin. Otherwise the note stays in the bin for 7 days." />}
        <div role="status" className="flex flex-col gap-1">
          {problem ? <p className={stops ? "text-alert" : "text-quiet"}>{problem}</p>
            : mode !== "never" && <p className="text-quiet">{goes ? `Goes on ${dayOf(new Date(goes).toISOString())}. ` : ""}We warn you a day before, and you can still keep it.</p>}
          {tooLate(next ? Date.parse(next) : null, goes) && <p className="text-alert">Its reminder is on {dayOf(next!)}, after the note is gone.</p>}
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => dialog.current?.close()}>Cancel</button><button className="btn btn-primary" disabled={stops}>Save rule</button></div>
      </form>
      {asking && <Confirm title="Delete it for good when the time comes?" detail="It will not go to the bin first, and it cannot be brought back. You still get a warning a day before."
        action="Yes, delete for good" onClose={() => setAsking(false)} onConfirm={save} />}
    </dialog>
  );
}
