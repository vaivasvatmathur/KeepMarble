/**
 * When a reminder fires. The same rules live in SQL (private.next_occurrence), because the scheduler
 * needs them there. repeat_vectors.test.sql is made from this file and proves that both agree.
 *
 * A repeat is counted from the first wall-clock time, so "the 31st" becomes the 28th in February and
 * the 31st again in March. A time that the clocks skip moves forward; one that happens twice fires the first time.
 */
const DAY = 86_400_000;
const days = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
export type Weekday = (typeof days)[number];
export interface Repeat { every: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"; interval: number; on: Weekday[] }
/** Wall-clock time without a zone: 2027-01-31T09:00. */
export type LocalTime = string;

const shape = /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;INTERVAL=([1-9]\d?))?(?:;BYDAY=((?:MO|TU|WE|TH|FR|SA|SU)(?:,(?:MO|TU|WE|TH|FR|SA|SU))*))?$/;
export function readRepeat(rule: string | null): Repeat | null {
  const m = rule && shape.exec(rule);
  if (!m || (m[3] && m[1] !== "WEEKLY")) return null;
  return { every: m[1] as Repeat["every"], interval: Number(m[2] ?? 1), on: (m[3]?.split(",") ?? []) as Weekday[] };
}

const formats = new Map<string, Intl.DateTimeFormat>();
function clock(at: number, zone: string): number {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    formats.set(zone, f);
  }
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second);
}
const read = (local: LocalTime) => Date.parse(`${local.slice(0, 16)}:00Z`);
const write = (wall: number): LocalTime => new Date(wall).toISOString().slice(0, 16);
export const toLocal = (at: number, zone: string): LocalTime => write(clock(at, zone));

function instant(wall: number, zone: string): number {
  // The offsets on both sides of any clock change near this time.
  const offsets = [wall - DAY, wall + DAY].map((t) => clock(t, zone) - t);
  const real = offsets.map((o) => wall - o).filter((t) => clock(t, zone) === wall);
  return real.length ? Math.min(...real) : wall - offsets[0]!;
}
export const toInstant = (local: LocalTime, zone: string): number => instant(read(local), zone);

function addMonths(wall: number, months: number): number {
  const d = new Date(wall), day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return d.setUTCDate(Math.min(day, last));
}
const weekOf = (wall: number) => Math.floor((Math.floor(wall / DAY) + 3) / 7);

/** The first time after `after`, or null if it never fires again. */
export function nextOccurrence(r: { local_time: LocalTime; timezone: string; rrule: string | null }, after: number): number | null {
  const first = read(r.local_time), rule = readRepeat(r.rrule);
  const when = (wall: number) => instant(wall, r.timezone);
  if (!rule) return when(first) > after ? when(first) : null;
  const here = clock(after, r.timezone);
  if (rule.on.length) {
    const from = Math.max(0, Math.floor((here - first) / DAY) - 1);
    for (let i = from; i <= from + 7 * rule.interval + 9; i++) {
      const wall = first + i * DAY;
      const right = rule.on.includes(days[new Date(wall).getUTCDay()]!) && (weekOf(wall) - weekOf(first)) % rule.interval === 0;
      if (right && when(wall) > after) return when(wall);
    }
    return null;
  }
  const byDay = rule.every === "DAILY" || rule.every === "WEEKLY";
  const size = rule.interval * (rule.every === "WEEKLY" ? 7 : rule.every === "YEARLY" ? 12 : 1);
  const a = new Date(first), b = new Date(here);
  const passed = byDay ? Math.floor((here - first) / DAY) : (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
  for (let k = Math.max(0, Math.floor(passed / size) - 1); ; k++) {
    const at = when(byDay ? first + k * size * DAY : addMonths(first, k * size));
    if (at > after) return at;
  }
}

const names: Record<Weekday, string> = { MO: "Monday", TU: "Tuesday", WE: "Wednesday", TH: "Thursday", FR: "Friday", SA: "Saturday", SU: "Sunday" };
export function repeatWords(rule: string | null): string {
  const r = readRepeat(rule);
  if (!r) return "";
  const unit = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" }[r.every];
  if (r.on.join() === "MO,TU,WE,TH,FR") return "every weekday";
  if (r.on.length) {
    const list = r.on.map((d) => names[d]), text = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0]!;
    return r.interval === 1 ? `every ${text}` : `every ${r.interval} weeks on ${text}`;
  }
  return r.interval === 1 ? `every ${unit}` : `every ${r.interval} ${unit}s`;
}

/** Tonight is 19:00, and is offered only while it is still ahead. */
export function snoozeTimes(now: number, zone: string): { label: string; at: number }[] {
  const today = toLocal(now, zone).slice(0, 10), tomorrow = write(read(`${today}T00:00`) + DAY).slice(0, 10);
  const tonight = toInstant(`${today}T19:00`, zone);
  return [
    { label: "10 minutes", at: now + 600_000 },
    ...(tonight > now + 1_800_000 ? [{ label: "Tonight", at: tonight }] : []),
    { label: "Tomorrow", at: toInstant(`${tomorrow}T09:00`, zone) },
  ];
}

/** The hour this person most often opens the app, once there is enough to tell. Counts has 24 numbers. */
export function usualHour(counts: readonly number[]): number | null {
  const total = counts.reduce((a, b) => a + b, 0), most = Math.max(0, ...counts);
  return total >= 10 && most / total >= 0.2 ? counts.indexOf(most) : null;
}

/** Whether a reminder would come after its note is gone. */
export const tooLate = (remindAt: number | null, deleteAt: number | null): boolean => remindAt !== null && deleteAt !== null && remindAt >= deleteAt;
