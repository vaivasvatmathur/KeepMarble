import { describe, expect, it } from "vitest";
import { nextCheck, perSpan, worthAnotherLook } from "./recap";

const now = Date.UTC(2027, 0, 31), DAY = 86_400_000;
const note = (id: string, age: number, more = {}) => ({ id, is_private: false, is_pinned: false, deleted_at: null, updated_at: new Date(now - age * DAY).toISOString(), ...more });

it("counts each time once, at the start of its span", () => expect(perSpan([0, 9, 10, 19, 20], [0, 10, 20])).toEqual([2, 2]));
describe("worthAnotherLook", () => {
  it("brings back only old, open notes", () => {
    const list = [note("new", 3), note("secret", 90, { is_private: true }), note("pinned", 90, { is_pinned: true }), note("bin", 90, { deleted_at: "x" })];
    expect(worthAnotherLook(list, now, 5)).toBeNull();
    expect(worthAnotherLook([...list, note("old", 40)], now, 5)?.id).toBe("old");
  });
  it("changes by day and stays the same within one", () => {
    const list = [note("a", 40), note("b", 30), note("c", 20)];
    expect([0, 1, 2, 3].map((d) => worthAnotherLook(list, now, d)?.id)).toEqual(["a", "b", "c", "a"]);
    expect(worthAnotherLook(list, now + 5000, 1)?.id).toBe("b");
  });
});
it("asks less often when quiet or failing, never at one fixed moment", () => {
  expect([0, 3, 6, 9, 60].map((q) => nextCheck(q, 0, 0.5))).toEqual([20_000, 40_000, 80_000, 120_000, 120_000]);
  expect([1, 2, 3, 9].map((f) => nextCheck(0, f, 0.5))).toEqual([40_000, 80_000, 160_000, 300_000]);
  expect(nextCheck(0, 0, 0)).toBeLessThan(nextCheck(0, 0, 1));
});
