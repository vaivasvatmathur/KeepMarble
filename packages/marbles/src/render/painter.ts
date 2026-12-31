/** Topic icons. Shown beside the note, not on the glass. */
export type IconName = "home" | "book" | "leaf" | "work" | "play" | "spark";

export type Rgb = readonly [number, number, number];
export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as Rgb;

export const Shape = { shadow: 0, marble: 1, ring: 2, shard: 3 } as const;
export interface Sprite {
  shape: (typeof Shape)[keyof typeof Shape];
  x: number;
  y: number;
  r: number;
  angle: number;
  colour: Rgb;
  alpha: number;
  /** 0 to 1. Decides the swirl inside. */
  seed: number;
  /** 0 clear, 1 fully clouded. */
  frost: number;
}
export interface Painter {
  readonly kind: "webgl" | "canvas";
  resize(width: number, height: number, dpr: number): void;
  draw(sprites: readonly Sprite[]): void;
  destroy(): void;
}
