export const surfaces = {
  light: { surface: "#F6F7F6", raised: "#FFFFFF", text: "#111614", quiet: "#59625F", line: "#E2E6E4", edge: "#858F8B" },
  dark: { surface: "#0A0D0C", raised: "#131817", text: "#EDF1EF", quiet: "#9AA5A1", line: "#252D2A", edge: "#6B7672" },
} as const;

/** The shelf the marbles sit on. Dark in both themes, so the glass can glow. */
export const stage = { back: "#0E1916", text: "#EDF1EF", quiet: "#A3B0AB" } as const;

/** Glass colours, for marbles and topic markers only. Decision 0007 explains the change from the brief. */
export const glass = {
  cobalt: "#3A5CD6",
  tangerine: "#DB6A34",
  cherry: "#BF3450",
  leaf: "#2B7F59",
  amber: "#D6A03C",
  plum: "#84489B",
} as const;

export type GlassColour = keyof typeof glass;

export const ink = { light: "#FFFFFF", dark: "#0B1614" } as const;

function luminance(hex: string): number {
  const channel = (at: number) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** WCAG contrast ratio between two #RRGGBB colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The text colour that reads best on a glass colour. */
export const inkOn = (colour: GlassColour): string =>
  contrast(ink.light, glass[colour]) >= contrast(ink.dark, glass[colour]) ? ink.light : ink.dark;
