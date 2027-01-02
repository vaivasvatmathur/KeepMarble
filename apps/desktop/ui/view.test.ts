import { expect, it } from "vitest";
import { rows, syncWords, type Note, type Reminder, type Saved } from "./view";

const now = new Date(2027, 0, 2, 12, 0).getTime() / 1000, iso = (h: number, day = 2) => new Date(2027, 0, day, h).toISOString();
const note = (id: string, more: Partial<Note> = {}): Note => ({ id, title: id, text: "", url: null, is_private: false, is_pinned: false, in_topic: false, updated_at: iso(1), ...more });
const due = (id: string, h: number, day = 2): Reminder => ({ id: `r-${id}`, note_id: id, title: id, fired_at: null, times: [{ occurrence: iso(h, day), show: iso(h, day) }] });
const saved = (show: Saved["options"]["show"], more: Partial<Saved> = {}): Saved => ({
  copy: { notes: [note("pin", { is_pinned: true }), note("late"), note("soon"), note("other", { in_topic: true }), note("rang")], topics: [],
    reminders: [due("late", 20), due("soon", 13), due("pin", 9, 5), { ...due("rang", 11), fired_at: iso(11), times: [] }] },
  last_sync: now, waiting: [], options: { size: "medium", theme: "system", opacity: 90, locked: false, show, topic: null, capture_keys: "", show_keys: "" }, ...more,
});
const names = (s: Saved) => rows({ saved: s, now }).map((r) => r.name);

it("shows pins, today or a topic, and always what is ringing", () => {
  expect(names(saved("pins"))).toEqual(["rang", "pin"]);
  expect(names(saved("today"))).toEqual(["rang", "soon", "late"]);
  expect(names(saved("topic"))).toEqual(["rang", "other"]);
});
it("counts a reminder as ringing when its time has passed here, without asking the server", () => {
  const s = saved("pins");
  s.copy.reminders = [due("pin", 11)];
  expect(rows({ saved: s, now })[0]).toMatchObject({ name: "pin", due: "Now", ringing: { reminder: "r-pin", occurrence: iso(11) } });
});
it("shows a note that waits to be sent, until the server's copy has it", () => {
  const waiting = [{ note_id: "new", content: { title: "Milk", body_text: "", url: null, is_private: false } }];
  expect(rows({ saved: saved("pins", { waiting }), now })[0]).toMatchObject({ name: "Milk", unsent: true });
  const s = saved("pins", { waiting });
  s.copy.notes.push(note("new", { is_pinned: true }));
  expect(names(s).filter((n) => n === "Milk" || n === "new")).toEqual(["new"]);
});
it("says how old the copy is, in words", () => {
  expect(syncWords({ saved: saved("pins"), problem: null, now })).toBe("Updated just now");
  expect(syncWords({ saved: saved("pins", { last_sync: now - 7200 }), problem: "offline", now })).toBe("Offline. Updated 2 h ago");
  expect(syncWords({ saved: saved("pins", { last_sync: null }), problem: null, now })).toBe("Not updated yet");
});
