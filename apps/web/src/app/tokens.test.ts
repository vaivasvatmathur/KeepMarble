import { readFileSync } from "node:fs";
import { contrast, paper, PAPER_TINT, stage, surfaces } from "@keepmarble/ui";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8").toUpperCase();
const block = (selector: string) => {
  const at = css.indexOf(`${selector.toUpperCase()} {`);
  return css.slice(at, css.indexOf("}", at));
};
const value = (text: string, name: string) => new RegExp(`--${name}: (#[0-9A-F]{6})`, "i").exec(text)![1]!;

describe.each([
  [":root", surfaces.light],
  ['[data-theme="dark"]', surfaces.dark],
  [':root:not([data-theme="light"])', surfaces.dark],
])("globals.css %s", (selector, theme) => {
  const text = block(selector);
  it("uses the design tokens", () => {
    for (const [name, colour] of Object.entries(theme)) expect(value(text, name)).toBe(colour);
  });
  it("keeps alert text at 4.5:1 and focus rings at 3:1", () => {
    for (const back of [theme.surface, theme.raised]) {
      expect(contrast(value(text, "alert"), back)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(value(text, "focus"), back)).toBeGreaterThanOrEqual(3);
    }
  });
});
it("keeps the accent and the main action readable in each theme", () => {
  for (const [selector, theme] of [[":root", surfaces.light], ['[data-theme="dark"]', surfaces.dark]] as const) {
    expect(value(block(selector), "accent")).toBe(theme.text);
    for (const name of ["accent", "primary"]) expect(contrast(value(block(selector), name), value(block(selector), `on-${name}`))).toBeGreaterThanOrEqual(4.5);
  }
  expect(value(block(":root"), "stage")).toBe(stage.back);
  expect(value(block(":root"), "paper")).toBe(paper.light);
  for (const dark of ['[data-theme="dark"]', ':root:not([data-theme="light"])']) expect(value(block(dark), "paper")).toBe(paper.dark);
  expect(css).toContain(`VAR(--DOT) ${PAPER_TINT * 100}%, VAR(--PAPER)`);
});
