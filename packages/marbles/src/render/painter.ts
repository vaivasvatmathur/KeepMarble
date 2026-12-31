export type IconName = "home" | "book" | "leaf" | "work" | "play" | "spark" | "lock" | "bag";
export const iconNames: readonly IconName[] = ["home", "book", "leaf", "work", "play", "spark", "lock", "bag"];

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
  icon: IconName | null;
  darkInk: boolean;
}
export interface Painter {
  readonly kind: "webgl" | "canvas";
  resize(width: number, height: number, dpr: number): void;
  draw(sprites: readonly Sprite[]): void;
  destroy(): void;
}

/** Draws one icon in a box of size s. Plain shapes, readable at 12 px. */
export function drawIcon(c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, name: IconName, s: number): void {
  const p = (x: number, y: number) => [x * s, y * s] as const;
  const line = (...points: (readonly [number, number])[]) => {
    points.forEach(([x, y], i) => (i ? c.lineTo(...p(x, y)) : c.moveTo(...p(x, y))));
  };
  c.lineWidth = s * 0.095;
  c.lineJoin = c.lineCap = "round";
  c.beginPath();
  switch (name) {
    case "home": line([0.2, 0.5], [0.5, 0.22], [0.8, 0.5]); line([0.3, 0.45], [0.3, 0.78], [0.7, 0.78], [0.7, 0.45]); break;
    case "book": line([0.5, 0.3], [0.2, 0.24], [0.2, 0.72], [0.5, 0.78], [0.8, 0.72], [0.8, 0.24], [0.5, 0.3], [0.5, 0.78]); break;
    case "leaf": c.moveTo(...p(0.24, 0.78)); c.quadraticCurveTo(...p(0.15, 0.25), ...p(0.8, 0.2)); c.quadraticCurveTo(...p(0.8, 0.8), ...p(0.32, 0.68)); line([0.24, 0.78], [0.55, 0.45]); break;
    case "work": c.rect(s * 0.2, s * 0.38, s * 0.6, s * 0.4); line([0.38, 0.38], [0.38, 0.24], [0.62, 0.24], [0.62, 0.38]); break;
    case "play": line([0.32, 0.22], [0.78, 0.5], [0.32, 0.78], [0.32, 0.22]); break;
    case "spark": line([0.5, 0.18], [0.5, 0.82]); line([0.18, 0.5], [0.82, 0.5]); line([0.3, 0.3], [0.7, 0.7]); line([0.7, 0.3], [0.3, 0.7]); break;
    case "lock": c.rect(s * 0.26, s * 0.46, s * 0.48, s * 0.34); c.moveTo(...p(0.36, 0.46)); c.lineTo(...p(0.36, 0.34)); c.arc(s * 0.5, s * 0.34, s * 0.14, Math.PI, 0); c.lineTo(...p(0.64, 0.46)); break;
    case "bag": line([0.36, 0.3], [0.64, 0.3]); c.moveTo(...p(0.4, 0.3)); c.bezierCurveTo(...p(0.05, 0.55), ...p(0.2, 0.82), ...p(0.5, 0.82)); c.bezierCurveTo(...p(0.8, 0.82), ...p(0.95, 0.55), ...p(0.6, 0.3)); break;
  }
  c.stroke();
}
