import { describe, expect, it } from "vitest";
import type { LocalNote, Marks } from "@/local/db";
import { fadingOf, isDue, marbleOf, wordsFor } from "./marble-of";

const now = new Date(2026, 5, 10, 15).getTime();
const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
const note = (marks: Marks, extra: Partial<LocalNote> = {}): LocalNote => ({
  id: "a", kind: "text", title: "T", body_json: null, body_text: "", url: null, is_pinned: false, is_private: false,
  created_at: at(0), deleted_at: null, edit_id: "e", updated_at: at(0), site_name: null, summary: null, marks, ...extra,
});

describe("marble meaning", () => {
  it("glows for reminders today and overdue ones, not tomorrow's", () => {
    expect([2, -30, 10].map((h) => isDue(note({ dueAt: at(h) }), now))).toEqual([true, true, false]);
  });
  it("fades over the last 72 hours only", () => {
    expect([100, 72, 36, 0, -5].map((h) => fadingOf(note({ deleteAt: at(h) }), now))).toEqual([0, 0, 0.5, 1, 1]);
  });
  it("says in words everything the marble shows", () => {
    const n = note({ dueAt: at(1), deleteAt: at(24), topic: { name: "Garden", colour: "leaf", icon: "leaf" } }, { is_pinned: true, is_private: true });
    expect(wordsFor(n, now)).toEqual(["Due today", "Pinned", "Private", "Garden", "Will be deleted in 24 hours"]);
  });
  it("is clear glass without a topic", () => expect(marbleOf(note({}), now)).toMatchObject({ colour: null, icon: null }));
});
