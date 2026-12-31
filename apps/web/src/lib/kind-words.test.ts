import { expect, it } from "vitest";
import { afterSaving, dayNumber, greeting, weekBounds } from "./kind-words";
import { sourceOf } from "./source";

const at = (h: number) => new Date(2027, 2, 28, h, 30).getTime();
it("greets by the clock and the name", () => {
  expect([3, 8, 13, 20].map((h) => greeting(at(h), h === 8 ? "Asha" : ""))).toEqual(["Still up", "Good morning, Asha", "Good afternoon", "Good evening"]);
});
it("says only what is true", () => {
  expect(afterSaving(1, 1)).toContain("one less");
  expect(afterSaving(7, 3)).toBe("Kept. 3 this week.");
  expect(afterSaving(7, 1)).toBe("Kept.");
});
it("has seven whole days that end tonight, also when the clocks change", () => {
  const b = weekBounds(at(13));
  expect(b).toHaveLength(8);
  expect(b.every((t) => new Date(t).getHours() === 0)).toBe(true);
  expect(b[7]! > at(13) && b[6]! < at(13)).toBe(true);
  expect(dayNumber(at(1))).toBe(dayNumber(at(23)));
});
it("knows a source by its real host", () => {
  const of = (url: string | null, kind = "link") => sourceOf({ url, kind } as Parameters<typeof sourceOf>[0]);
  expect([of("https://m.youtube.com/w"), of("https://old.reddit.com/r"), of("https://github.com/a"), of("https://notgithub.com/a"), of(null, "text")])
    .toEqual(["video", "post", "code", "article", "note"]);
});
