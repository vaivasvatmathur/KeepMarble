import type { LocalTime, Weekday } from "@keepmarble/core";

export interface When { local_time: LocalTime; rrule: string | null }
const pad = (n: number) => String(n).padStart(2, "0");
const write = (d: Date): LocalTime => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const weekdays: Record<string, Weekday> = { mon: "MO", tue: "TU", wed: "WE", thu: "TH", fri: "FR", sat: "SA", sun: "SU" };
const dayName = "(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?s?";
const units: Record<string, string> = { day: "DAILY", week: "WEEKLY", month: "MONTHLY", year: "YEARLY" };

/** Takes "every …" out of the words. What is left says when it starts. */
function takeRepeat(text: string): { rest: string; rrule: string | null } {
  const step = "(?:(other|second|\\d{1,2})\\s+)?";
  const plain = new RegExp(`\\b(?:every|each)\\s+${step}(day|week|month|year)s?\\b`).exec(text)
    ?? /\b()(daily|weekly|monthly|yearly)\b/.exec(text);
  const interval = (s: string | undefined) => (!s ? 1 : /\d/.test(s) ? Number(s) : 2);
  const part = (n: number) => (n > 1 ? `;INTERVAL=${n}` : "");
  if (/\b(?:every|each)\s+weekday\b/.test(text)) return { rest: text.replace(/\b(?:every|each)\s+weekday\b/, " "), rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" };
  if (plain) {
    const unit = plain[2]!, every = units[unit] ?? unit.toUpperCase();
    return { rest: text.replace(plain[0], " "), rrule: `FREQ=${every}${part(interval(plain[1]))}` };
  }
  const named = new RegExp(`\\b(?:every|each)\\s+${step}(${dayName}(?:\\s*(?:,|and|&)\\s*${dayName})*)\\b`).exec(text);
  if (named) {
    const on = [...new Set(named[2]!.match(new RegExp(dayName, "g"))!.map((d) => weekdays[d.slice(0, 3)]!))];
    const order = Object.values(weekdays);
    // The first time is the next of those days; with several, the repeat rule finds it.
    return { rest: text.replace(named[0], on.length === 1 ? named[2]! : " "), rrule: `FREQ=WEEKLY${part(interval(named[1]))};BYDAY=${on.sort((a, b) => order.indexOf(a) - order.indexOf(b)).join(",")}` };
  }
  return { rest: text, rrule: null };
}

const MORNING = 9, EVENING = 19;
/** Reads plain words, in the time zone of this device. Null if they name no time. The person confirms the result. */
export async function readWhen(input: string, now: number): Promise<When | null> {
  const chrono = await import("chrono-node");
  const { rest, rrule } = takeRepeat(input.toLowerCase().trim());
  // "the 31st", with no month: the next month that has one.
  const ordinal = /\b(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b(?!\s+(?:of|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/.exec(rest);
  const leap = /\b29(?:th)?\s+(?:of\s+)?feb(?:ruary)?\b|\bfeb(?:ruary)?\s+29(?:th)?\b(?!\s*,?\s*\d{4})/.exec(rest);
  const text = ordinal ? rest.replace(ordinal[0], " ") : leap ? rest.replace(leap[0], " ") : rest;
  const found = chrono.parse(text, new Date(now), { forwardDate: true })[0]?.start;
  if (!found && !rrule && !ordinal && !leap) return null;
  // Words are left that we cannot read. Better to say so than to guess.
  if (!found && /[a-z0-9]/.test(text.replace(/\b(?:on|at|from|starting|the|of|please|remind|me)\b/g, ""))) return null;
  const today = new Date(now);
  const d = found ? new Date(found.get("year")!, found.get("month")! - 1, found.get("day")!) : new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (found?.isCertain("hour")) d.setHours(found.get("hour")!, found.get("minute") ?? 0);
  else d.setHours(/\b(?:tonight|evening)\b/.test(text) ? EVENING : MORNING);
  if (leap) {
    for (let year = today.getFullYear(); ; year++) {
      const t = new Date(year, 1, 29, d.getHours(), d.getMinutes());
      if (t.getMonth() === 1 && t.getTime() > now) return { local_time: write(t), rrule };
    }
  }
  if (ordinal) {
    const day = Number(ordinal[1]);
    if (day < 1 || day > 31) return null;
    d.setFullYear(today.getFullYear(), today.getMonth(), 1);
    for (let i = 0; i < 24; i++) {
      const t = new Date(today.getFullYear(), today.getMonth() + i, day, d.getHours(), d.getMinutes());
      if (t.getDate() === day && t.getTime() > now) return { local_time: write(t), rrule };
    }
  }
  if (d.getTime() <= now && !found?.isCertain("day") && !found?.isCertain("month")) d.setDate(d.getDate() + 1);
  return { local_time: write(d), rrule };
}
