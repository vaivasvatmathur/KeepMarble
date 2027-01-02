/** What the widget shows, worked out from the copy. Pure, so it can be tested without a window. */
export interface Note { id: string; title: string; text: string; url: string | null; is_private: boolean; is_pinned: boolean; in_topic: boolean; updated_at: string }
export interface Reminder { id: string; note_id: string; title: string; fired_at: string | null; times: { occurrence: string; show: string }[] }
export interface Options { size: "small" | "medium" | "large"; theme: "system" | "light" | "dark"; opacity: number; locked: boolean; show: "pins" | "today" | "topic"; topic: string | null; capture_keys: string; show_keys: string }
export interface Saved {
  copy: { notes: Note[]; reminders: Reminder[]; topics: { id: string; name: string }[] };
  last_sync: number | null;
  waiting: { note_id: string; content: { title: string; body_text: string; url: string | null; is_private: boolean } }[];
  options: Options;
}
export interface View { link: "" | "waiting" | "connected"; problem: string | null; saved: Saved; autostart: boolean; site: string; now: number }
export interface Row { id: string; name: string; text: string; isPrivate: boolean; unsent: boolean; due: string | null; ringing: { reminder: string; occurrence: string } | null }

const clock = (at: Date) => at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export function rows({ saved, now }: Pick<View, "saved" | "now">): Row[] {
  const { copy, options, waiting } = saved, today = new Date(now * 1000);
  const made = copy.notes.map((n): Row & { today: boolean; at: number; pinned: boolean; topic: boolean } => {
    const r = copy.reminders.find((x) => x.note_id === n.id);
    const next = r?.times[0] && new Date(r.times[0].show);
    // It rings until it is answered. Once its time has passed here, it no longer waits for the server to say so.
    const moment = r?.fired_at ?? (next && next <= today ? r.times[0]!.occurrence : null);
    const ringing = r && moment ? { reminder: r.id, occurrence: moment } : null;
    return {
      id: n.id, name: n.title || n.url?.replace(/^https?:\/\/(www\.)?/i, "") || n.text.slice(0, 80) || "Picture", text: n.title ? n.text : "", isPrivate: n.is_private, unsent: false, ringing,
      due: ringing ? "Now" : next ? (sameDay(next, today) ? clock(next) : `${next.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}, ${clock(next)}`) : null,
      today: Boolean(ringing || (next && sameDay(next, today))), at: ringing ? 0 : (next?.getTime() ?? Infinity), pinned: n.is_pinned, topic: n.in_topic,
    };
  });
  const chosen = options.show === "today" ? made.filter((r) => r.today).sort((a, b) => a.at - b.at) : made.filter((r) => r.ringing || (options.show === "topic" ? r.topic : r.pinned));
  const known = new Set(copy.notes.map((n) => n.id));
  const unsent = waiting.filter((w) => !known.has(w.note_id)).map((w): Row => ({
    id: w.note_id, name: w.content.title || w.content.url || w.content.body_text.slice(0, 80), text: "", isPrivate: w.content.is_private, unsent: true, due: null, ringing: null,
  }));
  return [...unsent.reverse(), ...chosen.sort((a, b) => Number(Boolean(b.ringing)) - Number(Boolean(a.ringing))).map(({ id, name, text, isPrivate, unsent, due, ringing }) => ({ id, name, text, isPrivate, unsent, due, ringing }))];
}

export function syncWords({ saved, problem, now }: Pick<View, "saved" | "problem" | "now">): string {
  const { last_sync: last, waiting } = saved;
  const minutes = last === null ? null : Math.max(0, Math.floor((now - last) / 60));
  const ago = minutes === null ? "Not updated yet" : minutes < 2 ? "Updated just now" : minutes < 60 ? `Updated ${minutes} min ago` : minutes < 1440 ? `Updated ${Math.floor(minutes / 60)} h ago` : `Updated ${Math.floor(minutes / 1440)} days ago`;
  const unsent = waiting.length ? `. ${waiting.length === 1 ? "1 note waits" : `${waiting.length} notes wait`} to be sent` : "";
  return `${problem === "offline" ? "Offline. " : problem ? `${problem} ` : ""}${ago}${unsent}`;
}
