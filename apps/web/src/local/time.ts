import { nextOccurrence, toInstant, type LocalTime } from "@keepmarble/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LocalDb, LocalExpiry, LocalNote, LocalReminder, TimeCall } from "./db";

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

/** Shows the change at once and queues it. The server repeats each call safely, so order is all that matters. */
async function change(db: LocalDb, call: Omit<TimeCall, "seq">, local: () => Promise<unknown>): Promise<void> {
  await db.transaction("rw", db.reminders, db.expiries, db.calls, async () => {
    await local();
    await db.calls.add(call);
  });
}

export interface ReminderInput { local_time: LocalTime; timezone: string; rrule: string | null; urgent: boolean; nudge: boolean }
export async function saveReminder(db: LocalDb, noteId: string, r: ReminderInput, now = Date.now()): Promise<void> {
  const id = crypto.randomUUID();
  const next = r.rrule ? nextOccurrence(r, now) : toInstant(r.local_time, r.timezone);
  await change(db, { noteId, name: "save_reminder", args: { p_id: id, p_note_id: noteId, p_local_time: r.local_time, p_timezone: r.timezone, p_rrule: r.rrule, p_urgent: r.urgent, p_nudge: r.nudge } },
    () => db.reminders.put({ noteId, id, ...r, next_at: next === null ? null : iso(next), snooze_at: null, fired_at: null }));
}
export const removeReminder = (db: LocalDb, noteId: string) =>
  change(db, { noteId, name: "remove_reminder", args: { p_note_id: noteId } }, () => db.reminders.delete(noteId));

/** The occurrence that waits for an answer: the server's, or one that this device sees is due. */
export function waitingSince(r: LocalReminder, now: number): string | null {
  const due = [r.next_at, r.snooze_at].filter((t): t is string => t !== null && Date.parse(t) <= now);
  return due.sort().at(-1) ?? r.fired_at;
}
/** When it will ring next, or since when it waits. */
export const dueAt = (r: LocalReminder): string | null => r.fired_at ?? [r.next_at, r.snooze_at].filter((t): t is string => t !== null).sort()[0] ?? null;

export async function answerReminder(db: LocalDb, r: LocalReminder, until: number | null, now = Date.now()): Promise<void> {
  const occurrence = waitingSince(r, now);
  if (!occurrence) return;
  const passed = r.next_at !== null && Date.parse(r.next_at) <= Date.parse(occurrence);
  const next = passed ? nextOccurrence(r, Math.max(now, Date.parse(occurrence))) : r.next_at === null ? null : Date.parse(r.next_at);
  await change(db, { noteId: r.noteId, name: "answer_reminder", args: { p_id: r.id, p_occurrence: occurrence, p_until: until === null ? null : iso(until) } }, async () => {
    if (until === null && next === null) {
      await db.reminders.delete(r.noteId);
      // Its day of notice starts now.
      await db.expiries.where("noteId").equals(r.noteId).and((e) => e.mode === "after_done").modify({ delete_at: iso(now + DAY), warned_at: iso(now) });
    } else await db.reminders.update(r.noteId, { next_at: next === null ? null : iso(next), snooze_at: until === null ? null : iso(until), fired_at: null });
  });
}

export type ExpiryInput = { mode: "on_date"; delete_at: string; permanent: boolean } | { mode: "after_done"; permanent: boolean } | { mode: "unused_for"; days: number; permanent: boolean };
export async function setExpiry(db: LocalDb, noteId: string, e: ExpiryInput | null, now = Date.now()): Promise<void> {
  const at = e?.mode === "on_date" ? e.delete_at : null, days = e?.mode === "unused_for" ? e.days : null;
  await change(db, { noteId, name: "set_expiry", args: { p_note_id: noteId, p_mode: e?.mode ?? null, p_delete_at: at, p_days: days, p_permanent: e?.permanent ?? false } },
    () => e ? db.expiries.put({ noteId, mode: e.mode, delete_at: days ? iso(now + days * DAY) : at, unused_days: days, permanent: e.permanent, warned_at: null }) : db.expiries.delete(noteId));
}
export async function extendExpiry(db: LocalDb, e: LocalExpiry, days: number, now = Date.now()): Promise<void> {
  const to = iso(Math.max(now, Date.parse(e.delete_at ?? iso(now))) + days * DAY);
  await change(db, { noteId: e.noteId, name: "extend_expiry", args: { p_note_id: e.noteId, p_to: to } }, () => db.expiries.update(e.noteId, { delete_at: to, warned_at: null }));
}

const openedNow = new Set<string>();
/** Once a visit is enough: the rule counts days. The hour stays on this device, for the suggestion. */
export async function noteOpened(db: LocalDb, noteId: string): Promise<void> {
  if (openedNow.has(noteId)) return;
  openedNow.add(noteId);
  await db.calls.add({ noteId, name: "open_note", args: { p_note_id: noteId } });
}
export async function countOpening(db: LocalDb, now = new Date()): Promise<void> {
  const key = `hour:${now.getHours()}`;
  await db.transaction("rw", db.meta, async () => db.meta.put({ key, value: ((await db.meta.get(key))?.value ?? 0) + 1 }));
}
export const openingHours = async (db: LocalDb): Promise<number[]> =>
  (await db.meta.bulkGet(Array.from({ length: 24 }, (_, h) => `hour:${h}`))).map((m) => m?.value ?? 0);

/** Copies the server's reminders and rules here, unless something is still waiting to be sent. */
export async function copyTimes(db: LocalDb, supabase: SupabaseClient): Promise<void> {
  const [reminders, rules] = await Promise.all([
    supabase.from("reminders").select("id, note_id, local_time, timezone, rrule, next_fire_at, snooze_at, fired_at, is_urgent, nudge").eq("status", "active"),
    supabase.from("expiry_rules").select("note_id, mode, delete_at, unused_days, permanent, warned_at"),
  ]);
  if (reminders.error || rules.error) throw new Error("Reminders could not be read");
  await db.transaction("rw", db.reminders, db.expiries, db.calls, async () => {
    if (await db.calls.where("name").notEqual("open_note").count()) return;
    await Promise.all([db.reminders.clear(), db.expiries.clear()]);
    await db.reminders.bulkPut(reminders.data.map((r) => ({
      noteId: r.note_id, id: r.id, local_time: r.local_time.slice(0, 16), timezone: r.timezone, rrule: r.rrule,
      next_at: r.next_fire_at, snooze_at: r.snooze_at, fired_at: r.fired_at, urgent: r.is_urgent, nudge: r.nudge,
    })));
    await db.expiries.bulkPut(rules.data.map(({ note_id, ...e }) => ({ noteId: note_id, ...e })));
  });
}

export interface Waiting { note: LocalNote; reminder?: LocalReminder; expiry?: LocalExpiry; at: string }
/** Reminders that want an answer, and notes that will soon be deleted. Oldest first. */
export async function waitingNow(db: LocalDb, now: number): Promise<Waiting[]> {
  const [notes, reminders, expiries] = await Promise.all([db.notes.filter((n) => !n.deleted_at).toArray(), db.reminders.toArray(), db.expiries.toArray()]);
  const byId = new Map(notes.map((n) => [n.id, n])), out: Waiting[] = [];
  for (const reminder of reminders) {
    const note = byId.get(reminder.noteId), at = waitingSince(reminder, now);
    if (note && at) out.push({ note, reminder, at });
  }
  for (const expiry of expiries) {
    const note = byId.get(expiry.noteId);
    if (note && expiry.warned_at && expiry.delete_at) out.push({ note, expiry, at: expiry.warned_at });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
