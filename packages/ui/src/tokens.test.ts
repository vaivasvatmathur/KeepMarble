import { describe, expect, it } from "vitest";
import { contrast, glass, inkOn, paper, PAPER_TINT, stage, surfaces, type GlassColour } from "./tokens";

describe("contrast", () => {
  it("matches the WCAG reference values", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });

  for (const [theme, s] of Object.entries(surfaces)) {
    for (const text of ["text", "quiet"] as const) {
      for (const back of ["surface", "raised"] as const) {
        it(`${theme}: ${text} on ${back} is at least 4.5:1`, () => {
          expect(contrast(s[text], s[back])).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
  }

  for (const colour of Object.keys(glass) as GlassColour[]) {
    it(`button text on ${colour} is at least 4.5:1`, () => {
      expect(contrast(inkOn(colour), glass[colour])).toBeGreaterThanOrEqual(4.5);
    });
  }
});

it("field borders are at least 3:1, and stage text at least 4.5:1", () => {
  for (const s of Object.values(surfaces)) for (const back of [s.surface, s.raised]) expect(contrast(s.edge, back)).toBeGreaterThanOrEqual(3);
  for (const text of [stage.text, stage.quiet]) expect(contrast(text, stage.back)).toBeGreaterThanOrEqual(4.5);
});

it("words on paper are at least 4.5:1, whatever the topic", () => {
  const mix = (a: string, b: string, part: number) =>
    "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, "0")).join("");
  for (const theme of ["light", "dark"] as const)
    for (const colour of Object.values(glass))
      for (const words of [surfaces[theme].text, surfaces[theme].quiet]) expect(contrast(words, mix(colour, paper[theme], PAPER_TINT))).toBeGreaterThanOrEqual(4.5);
});
