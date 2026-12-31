import { nextOccurrence, repeatWords, toInstant } from "@keepmarble/core";

const full = (zone: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: zone });
const zoneName = (zone: string, at: number) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: "long" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? zone;
const short = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
export const shortTime = (iso: string) => short.format(new Date(iso));
export const dayOf = (iso: string) => day.format(new Date(iso));

/** The first time it rings, and the sentence that a person confirms. */
export function plan(r: { local_time: string; timezone: string; rrule: string | null }, now: number): { at: number | null; words: string } {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(r.local_time)) return { at: null, words: "Choose a date and a time." };
  const at = r.rrule ? nextOccurrence(r, now) : toInstant(r.local_time, r.timezone);
  if (at === null || at <= now) return { at: null, words: "That time has passed. Choose a later one." };
  const repeat = repeatWords(r.rrule);
  return { at, words: `${full(r.timezone).format(at)}${repeat ? `, then ${repeat}` : ""} (${zoneName(r.timezone, at)})` };
}
