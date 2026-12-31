export const surfaces = {
  light: { surface: "#EEF2F1", raised: "#FAFCFB", text: "#12352F", quiet: "#4A635D", line: "#CBD6D3" },
  dark: { surface: "#0B1614", raised: "#12211E", text: "#E4EFEB", quiet: "#9DB5AE", line: "#27403A" },
} as const;

/** Glass colours, for marbles, topic markers and one primary action per screen. */
export const glass = {
  cobalt: "#2447D8",
  tangerine: "#F2691B",
  cherry: "#C8203F",
  leaf: "#1D864A", // The brief's #1E8A4C gave 4.38:1 with its best text colour.
  amber: "#E9A400",
  plum: "#7A2E8E",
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
