export const surfaces = {
  light: { surface: "#ECEFE8", raised: "#FAFBF7", text: "#1A2320", quiet: "#505A55", line: "#D9DED5", edge: "#77817C" },
  dark: { surface: "#121715", raised: "#1B2220", text: "#E4EAE7", quiet: "#A3AEA9", line: "#2D3633", edge: "#7A8681" },
} as const;

/** Notes on the board. Paper takes a little of its topic's colour, never more than PAPER_TINT. */
export const paper = { light: "#FFFCF2", dark: "#252E2A" } as const;
export const PAPER_TINT = 0.1;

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
