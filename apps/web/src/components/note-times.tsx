"use client";
import { repeatWords } from "@keepmarble/core";
import { useLiveQuery } from "dexie-react-hooks";
import { AlarmClock, Hourglass } from "lucide-react";
import { useState } from "react";
import { dayOf, shortTime } from "@/lib/time-words";
import type { LocalNote } from "@/local/db";
import { dueAt } from "@/local/time";
import { ExpiryDialog } from "./expiry-dialog";
import { ReminderDialog } from "./reminder-dialog";
import { useStore } from "./store";
import { Toast, useToast } from "./toast";

/** On the note's page: when it comes back, and when it goes. */
export function NoteTimes({ note }: { note: LocalNote }) {
  const { db } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState<"remind" | "expire" | null>(null);
  const reminder = useLiveQuery(() => db.reminders.get(note.id), [db, note.id]);
  const expiry = useLiveQuery(() => db.expiries.get(note.id), [db, note.id]);
  const due = reminder && dueAt(reminder);
  const goes = expiry && (expiry.delete_at ? `Goes on ${dayOf(expiry.delete_at)}` : "Goes a day after its reminder is done");
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => setOpen("remind")}><AlarmClock size={16} strokeWidth={1.75} aria-hidden />
          {due ? <><span className="sr-only">Reminder: </span>{shortTime(due)}{reminder.rrule && `, ${repeatWords(reminder.rrule)}`}</> : "Remind me"}</button>
        <button className="btn" data-tour="expiry" onClick={() => setOpen("expire")}><Hourglass size={16} strokeWidth={1.75} aria-hidden />{goes ?? "Set a deletion rule"}</button>
      </div>
      {open === "remind" && <ReminderDialog note={note} onClose={() => setOpen(null)} onSaved={toast.show} />}
      {open === "expire" && <ExpiryDialog note={note} onClose={() => setOpen(null)} onSaved={toast.show} />}
      <Toast {...toast} />
    </>
  );
}
