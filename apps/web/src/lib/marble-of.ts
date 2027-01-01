import type { Marble } from "@keepmarble/marbles";
import { readLink } from "./links";
import type { Bag } from "@keepmarble/marbles/arrange";
import type { LocalNote } from "@/local/db";
import { shortTime } from "./time-words";

const HOUR = 3_600_000;
const FADE_HOURS = 72;

/** Until the page's own title arrives: “Issue 12 · ada/engine” when the address says that much. */
function linkName(url: string): string {
  const link = readLink(url);
  return link?.detail ? `${link.what} · ${link.detail}` : url;
}
export const nameOf = (n: LocalNote) =>
  n.title || (n.url && linkName(n.url)) || n.body_text.slice(0, 80) || (n.kind === "image" ? "Picture" : "Untitled note");

/** Due today, or overdue. */
export function isDue(n: LocalNote, now: number): boolean {
  if (!n.marks?.dueAt) return false;
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  return Date.parse(n.marks.dueAt) < end.getTime();
}

export function fadingOf(n: LocalNote, now: number): number {
  if (!n.marks?.deleteAt) return 0;
  const left = (Date.parse(n.marks.deleteAt) - now) / HOUR;
  return Math.min(1, Math.max(0, 1 - left / FADE_HOURS));
}

/** Everything the marble shows by colour, size or motion, in words. */
export function wordsFor(n: LocalNote, now: number): string[] {
  const out: string[] = [];
  if (isDue(n, now)) out.push("Due today");
  else if (n.marks?.dueAt) out.push(`Reminder ${shortTime(n.marks.dueAt)}`);
  if (n.is_pinned) out.push("Pinned first");
  if (n.is_private) out.push("Private");
  if (n.marks?.topic) out.push(n.marks.topic.name);
  if (n.marks?.deleteAt && fadingOf(n, now) > 0) {
    const hours = Math.max(1, Math.round((Date.parse(n.marks.deleteAt) - now) / HOUR));
    out.push(hours < 36 ? `Will be deleted in ${hours} ${hours === 1 ? "hour" : "hours"}` : `Will be deleted in ${Math.round(hours / 24)} days`);
  }
  return out;
}

export const marbleOf = (n: LocalNote, now: number): Marble => ({
  id: n.id,
  title: nameOf(n),
  colour: n.marks?.topic?.colour ?? null,
  pinned: n.is_pinned,
  private: n.is_private,
  dueToday: isDue(n, now),
  fading: fadingOf(n, now),
  bag: 0,
});

export const bagName = (b: Bag<{ note: LocalNote }>) => (b.topic ? `${b.items.length} more in ${b.topic}` : `${b.items.length} more notes`);
export const marbleOfBag = (b: Bag<{ note: LocalNote }>): Marble => ({
  id: b.id,
  title: bagName(b),
  colour: b.items[0]?.note.marks?.topic && b.topic ? b.items[0].note.marks.topic.colour : null,
  pinned: false,
  private: false,
  dueToday: false,
  fading: 0,
  bag: b.items.length,
});
