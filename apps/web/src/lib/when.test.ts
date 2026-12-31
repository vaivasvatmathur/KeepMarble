import { describe, expect, it } from "vitest";
import { readWhen } from "./when";

// Tuesday 5 January 2027, 10:00 on this device.
const now = new Date(2027, 0, 5, 10).getTime();
describe("plain words", () => {
  it.each([
    ["tomorrow at 8", "2027-01-06T08:00", null],
    ["friday 5pm", "2027-01-08T17:00", null],
    ["in 10 minutes", "2027-01-05T10:10", null],
    ["at 9", "2027-01-06T09:00", null],
    ["tomorrow", "2027-01-06T09:00", null],
    ["tonight", "2027-01-05T19:00", null],
    ["14 March", "2027-03-14T09:00", null],
    ["the 31st", "2027-01-31T09:00", null],
    ["on the 3rd at 18:30", "2027-02-03T18:30", null],
    ["every day at 9", "2027-01-06T09:00", "FREQ=DAILY"],
    ["every day at 18:00", "2027-01-05T18:00", "FREQ=DAILY"],
    ["daily", "2027-01-06T09:00", "FREQ=DAILY"],
    ["every weekday at 7:30", "2027-01-06T07:30", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"],
    ["every Monday at 8", "2027-01-11T08:00", "FREQ=WEEKLY;BYDAY=MO"],
    ["every tuesday and thursday at 6pm", "2027-01-05T18:00", "FREQ=WEEKLY;BYDAY=TU,TH"],
    ["every other friday", "2027-01-08T09:00", "FREQ=WEEKLY;INTERVAL=2;BYDAY=FR"],
    ["every 3 months on the 31st", "2027-01-31T09:00", "FREQ=MONTHLY;INTERVAL=3"],
    ["every year on 29 February", "2028-02-29T09:00", "FREQ=YEARLY"],
  ])("%s", async (text, local_time, rrule) => expect(await readWhen(text, now)).toEqual({ local_time, rrule }));
  it.each(["", "milk", "the 45th", "every day at teatime", "every year on 31 June"])("says nothing about “%s”", async (text) => expect(await readWhen(text, now)).toBeNull());
});
