import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nextOccurrence, readRepeat, repeatWords, snoozeTimes, toInstant, toLocal, tooLate, usualHour } from "./remind";

const NY = "America/New_York";
const at = (iso: string) => Date.parse(iso);
/** The next n times, as wall-clock text. */
function run(local_time: string, timezone: string, rrule: string | null, n: number, after = "2000-01-01T00:00Z"): string[] {
  const out: string[] = [];
  let t: number | null = at(after);
  for (let i = 0; i < n; i++) {
    t = nextOccurrence({ local_time, timezone, rrule }, t);
    if (t === null) break;
    out.push(toLocal(t, timezone));
  }
  return out;
}

describe("clock changes", () => {
  it("moves a skipped time forward, once, and returns to it the next day", () => {
    expect(run("2026-03-07T02:30", NY, "FREQ=DAILY", 3)).toEqual(["2026-03-07T02:30", "2026-03-08T03:30", "2026-03-09T02:30"]);
  });
  it("fires a doubled time once, the first time", () => {
    expect(new Date(toInstant("2026-11-01T01:30", NY)).toISOString()).toBe("2026-11-01T05:30:00.000Z");
    expect(run("2026-10-31T01:30", NY, "FREQ=DAILY", 3)).toEqual(["2026-10-31T01:30", "2026-11-01T01:30", "2026-11-02T01:30"]);
  });
  it("keeps 9:00 at 9:00 across both changes", () => {
    for (const day of ["2026-03-06", "2026-10-30"]) expect(run(`${day}T09:00`, NY, "FREQ=DAILY", 5).map((t) => t.slice(11))).toEqual(Array(5).fill("09:00"));
  });
  it("knows a half-hour change", () => {
    expect(run("2026-10-03T02:15", "Australia/Lord_Howe", "FREQ=DAILY", 2)).toEqual(["2026-10-03T02:15", "2026-10-04T02:45"]);
  });
});

describe("the calendar", () => {
  it("keeps the 31st, and uses the last day of shorter months", () => {
    expect(run("2027-01-31T09:00", "UTC", "FREQ=MONTHLY", 5).map((t) => t.slice(0, 10))).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
  });
  it("keeps 29 February", () => {
    expect(run("2028-02-29T09:00", "UTC", "FREQ=YEARLY", 5).map((t) => t.slice(0, 10))).toEqual(["2028-02-29", "2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  });
  it("knows weekdays and every second week", () => {
    expect(run("2027-01-01T08:00", "UTC", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", 3).map((t) => t.slice(0, 10))).toEqual(["2027-01-01", "2027-01-04", "2027-01-05"]);
    expect(run("2027-01-06T08:00", "UTC", "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE", 4).map((t) => t.slice(0, 10))).toEqual(["2027-01-06", "2027-01-18", "2027-01-20", "2027-02-01"]);
  });
});

it("a person who changes time zone keeps the wall-clock time", () => {
  const r = { local_time: "2027-01-05T09:00", rrule: "FREQ=DAILY" }, after = at("2027-01-10T12:00Z");
  expect(new Date(nextOccurrence({ ...r, timezone: "Asia/Kolkata" }, after)!).toISOString()).toBe("2027-01-11T03:30:00.000Z");
  expect(new Date(nextOccurrence({ ...r, timezone: "Europe/Paris" }, after)!).toISOString()).toBe("2027-01-11T08:00:00.000Z");
});

it("fires once without a repeat, and refuses rules it does not know", () => {
  expect(run("2027-01-01T08:00", "UTC", null, 3)).toHaveLength(1);
  for (const bad of ["FREQ=HOURLY", "FREQ=DAILY;INTERVAL=0", "FREQ=MONTHLY;BYDAY=MO", "FREQ=DAILY;COUNT=3", ""]) expect(readRepeat(bad)).toBeNull();
});

const zones = ["UTC", NY, "Europe/London", "Europe/Dublin", "Asia/Kolkata", "Australia/Lord_Howe", "America/Sao_Paulo", "Pacific/Auckland", "Asia/Kathmandu"];
const rules = [null, "FREQ=DAILY", "FREQ=DAILY;INTERVAL=3", "FREQ=WEEKLY", "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH,SU", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "FREQ=MONTHLY", "FREQ=MONTHLY;INTERVAL=5", "FREQ=YEARLY", "FREQ=YEARLY;INTERVAL=4"];
it("always moves forward and never skips a time", () => {
  const minute = fc.integer({ min: at("2024-01-01T00:00Z") / 60_000, max: at("2032-01-01T00:00Z") / 60_000 }).map((m) => m * 60_000);
  fc.assert(fc.property(minute, minute, fc.constantFrom(...zones), fc.constantFrom(...rules), (start, after, timezone, rrule) => {
    const r = { local_time: new Date(start).toISOString().slice(0, 16), timezone, rrule };
    const next = nextOccurrence(r, after);
    if (next === null) return rrule === null;
    // Asking from any moment before it gives the same answer.
    return next > after && nextOccurrence(r, next - 1) === next && nextOccurrence(r, Math.floor((after + next) / 2)) === next;
  }), { numRuns: 500 });
});

it("writes the cases that the database must answer the same way", async () => {
  const local = ["2026-01-31T09:00", "2026-03-07T02:30", "2026-03-28T01:30", "2026-10-03T02:15", "2026-10-24T01:30", "2026-10-31T01:30", "2028-02-29T23:59"];
  const lines: string[] = [];
  local.forEach((local_time, i) => zones.forEach((timezone, z) => rules.forEach((rrule, k) => {
    // A different distance each time, so months, years and clock changes are all crossed.
    const after = toInstant(local_time, timezone) + (((i * 7 + z * 13 + k * 29) % 60) * 11 - 20) * 86_400_000 + (i + z + k) * 1_234_000;
    const next = nextOccurrence({ local_time, timezone, rrule }, after);
    lines.push(`('${local_time}','${timezone}',${rrule ? `'${rrule}'` : "null"},'${new Date(after).toISOString()}',${next === null ? "null" : `'${new Date(next).toISOString()}'`})`);
  })));
  await expect(`-- Made by packages/core/src/remind.test.ts (vitest -u). Do not edit.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);
create temp table v (local_time timestamp, zone text, rule text, after timestamptz, expected timestamptz);
insert into v values
${lines.join(",\n")};
select is((select count(*) from v), ${lines.length}::bigint, 'all cases are here');
select is_empty($$ select v.*, private.next_occurrence(local_time, zone, rule, after) as got from v
  where private.next_occurrence(local_time, zone, rule, after) is distinct from expected $$, 'SQL and TypeScript agree on every repeat');
select * from finish();
rollback;
`).toMatchFileSnapshot("../../../supabase/tests/repeat_vectors.test.sql");
});

it("says repeats in words", () => {
  expect(["FREQ=DAILY", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "FREQ=WEEKLY;BYDAY=MO,TH", "FREQ=WEEKLY;INTERVAL=2;BYDAY=FR", "FREQ=MONTHLY;INTERVAL=3", null].map(repeatWords))
    .toEqual(["every day", "every weekday", "every Monday and Thursday", "every 2 weeks on Friday", "every 3 months", ""]);
});
it("offers tonight only while it is ahead", () => {
  expect(snoozeTimes(at("2027-01-05T10:00Z"), "UTC").map((s) => s.label)).toEqual(["10 minutes", "Tonight", "Tomorrow"]);
  expect(snoozeTimes(at("2027-01-05T18:45Z"), "UTC").map((s) => s.label)).toEqual(["10 minutes", "Tomorrow"]);
  expect(toLocal(snoozeTimes(at("2026-03-07T20:00Z"), NY).at(-1)!.at, NY)).toBe("2026-03-08T09:00");
});
it("suggests an hour only with enough to go on", () => {
  const counts = Array<number>(24).fill(0);
  counts[20] = 9;
  expect(usualHour(counts)).toBeNull();
  counts[20] = 12;
  expect(usualHour(counts)).toBe(20);
  expect(usualHour(Array<number>(24).fill(5))).toBeNull();
});
it("sees a reminder that comes after the deletion", () => {
  expect([tooLate(2, 1), tooLate(1, 2), tooLate(null, 1), tooLate(1, null)]).toEqual([true, false, false, false]);
});
