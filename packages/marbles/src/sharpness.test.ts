import { expect, it } from "vitest";
import { sharpness } from "./tray";

it("draws ordinary screens at twice their pixels, in whole multiples", () => {
  expect(sharpness(1000 * 240, 1, "webgl")).toBe(2);
  expect(sharpness(1000 * 240, 1.25, "webgl")).toBe(2.5);
});
it("stays within reach of the graphics card, and leaves sharp screens alone", () => {
  expect(sharpness(1920 * 1000, 1.25, "webgl")).toBe(1.25);
  expect(sharpness(400 * 240, 2, "webgl")).toBe(2);
  expect(sharpness(400 * 240, 4, "webgl")).toBe(3);
  expect(sharpness(1000 * 240, 1.25, "canvas")).toBe(1.25);
});
