import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { LocalDb } from "./db";
import { capture, deleteForGood } from "./notes";
import { RefusedError, syncOnce, type Transport } from "./sync";
import { answerReminder, extendExpiry, saveReminder, setExpiry, waitingNow } from "./time";

const HOUR = 3_600_000, now = Date.parse("2027-01-05T10:00:00Z");
const daily = { local_time: "2027-01-05T11:00", timezone: "UTC", rrule: "FREQ=DAILY", urgent: false, nudge: false };
let db: LocalDb, log: string[], id: string;
const transport = (call: Transport["call"] = async (c) => void log.push(c.name)): Transport => ({
  push: async (e) => { log.push("note"); return { status: "applied", note: { ...e.content!, id: e.noteId, edit_id: e.editId, updated_at: e.editedAt, site_name: null, summary: null } }; },
  purge: async () => void log.push("purge"), pull: async (after) => ({ notes: [], purged: [], revision: after }), call,
});
beforeEach(async () => {
  db = new LocalDb(crypto.randomUUID());
  log = [];
  id = (await capture(db, "Water the fern"))!.id;
});

it("a reminder set with no connection rings here, and is sent after its note", async () => {
  await saveReminder(db, id, daily, now);
  expect(await waitingNow(db, now)).toEqual([]);
  expect(await waitingNow(db, now + HOUR)).toMatchObject([{ note: { title: "Water the fern" }, at: "2027-01-05T11:00:00.000Z" }]);
  await expect(syncOnce(db, transport(() => Promise.reject(new TypeError("offline"))))).rejects.toThrow();
  expect(await db.calls.count()).toBe(1);
  log = [];
  await syncOnce(db, transport());
  expect(log).toEqual(["save_reminder"]);
  expect(await db.calls.count()).toBe(0);
});

it("done moves a repeat on, snooze brings it back, and a single one ends", async () => {
  await saveReminder(db, id, daily, now);
  await answerReminder(db, (await db.reminders.get(id))!, null, now + HOUR);
  expect(await db.reminders.get(id)).toMatchObject({ next_at: "2027-01-06T11:00:00.000Z", fired_at: null });
  await answerReminder(db, { ...(await db.reminders.get(id))!, fired_at: "2027-01-05T11:00:00.000Z" }, now + 2 * HOUR, now + HOUR);
  expect(await waitingNow(db, now + HOUR)).toHaveLength(0);
  expect(await waitingNow(db, now + 2 * HOUR)).toHaveLength(1);
  await saveReminder(db, id, { ...daily, rrule: null }, now);
  await setExpiry(db, id, { mode: "after_done", permanent: false }, now);
  await answerReminder(db, (await db.reminders.get(id))!, null, now + HOUR);
  expect(await db.reminders.count()).toBe(0);
  expect(await waitingNow(db, now + HOUR)).toMatchObject([{ expiry: { delete_at: "2027-01-06T11:00:00.000Z" } }]);
  await extendExpiry(db, (await db.expiries.get(id))!, 7, now + HOUR);
  expect(await waitingNow(db, now + HOUR)).toEqual([]);
  expect((await db.expiries.get(id))!.delete_at).toBe("2027-01-13T11:00:00.000Z");
});

it("a refused change is explained, and does not block the rest", async () => {
  await saveReminder(db, id, daily, now);
  await setExpiry(db, id, { mode: "unused_for", days: 30, permanent: false }, now);
  await syncOnce(db, transport(async (c) => {
    if (c.name === "save_reminder") throw new RefusedError("no");
    log.push(c.name);
  }));
  expect(log).toEqual(["note", "set_expiry"]);
  expect(await db.notices.toArray()).toMatchObject([{ kind: "time_refused", title: "Water the fern" }]);
});

it("deleting a note for good takes its reminder and waiting changes with it", async () => {
  await saveReminder(db, id, daily, now);
  await setExpiry(db, id, { mode: "after_done", permanent: true }, now);
  await deleteForGood(db, id);
  expect([await db.reminders.count(), await db.expiries.count(), await db.calls.count()]).toEqual([0, 0, 0]);
});
