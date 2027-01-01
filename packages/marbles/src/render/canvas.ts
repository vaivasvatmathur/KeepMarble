import { Shape, type Painter, type Rgb, type Sprite } from "./painter";

const css = ([r, g, b]: Rgb, a = 1) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${a})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as unknown as Rgb;
const white: Rgb = [1, 1, 1], black: Rgb = [0, 0, 0], cloud: Rgb = [0.86, 0.9, 0.89];

type Ctx = CanvasRenderingContext2D;
/** One turn, in fixed steps, so a rolling marble uses pictures it already has. */
const TURNS = 96;
const MOST_PICTURES = 800;

/** The ball without its ribbons. It never turns, because the light stays where it is. */
function paintBall(c: Ctx, r: number, base: Rgb) {
  const ball = c.createRadialGradient(r * 0.35, r * 0.5, r * 0.1, 0, 0, r);
  ball.addColorStop(0, css(mix(base, white, 0.25)));
  ball.addColorStop(0.7, css(mix(base, black, 0.35)));
  ball.addColorStop(0.9, css(mix(base, black, 0.5)));
  ball.addColorStop(1, css(mix(base, white, 0.2)));
  c.fillStyle = ball;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
}
/** The ribbon core: curved bands across a smaller ball. This is the part that turns. */
function paintCore(c: Ctx, r: number, base: Rgb) {
  c.beginPath();
  c.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = css(mix(base, black, 0.3));
  c.fillRect(-r, -r, r * 2, r * 2);
  for (const [at, wide, colour] of [[-0.52, 0.3, base], [0.08, 0.62, mix(base, white, 0.3)], [0.08, 0.34, mix(base, white, 0.88)], [0.66, 0.22, base]] as const) {
    c.strokeStyle = css(colour);
    c.lineWidth = r * wide;
    c.beginPath();
    c.moveTo(-r, r * (at + 0.34));
    c.bezierCurveTo(-r * 0.4, r * (at - 0.5), r * 0.4, r * (at + 0.5), r, r * (at - 0.34));
    c.stroke();
  }
}
/** Light and shade on top. */
function paintLight(c: Ctx, r: number, frost: number) {
  if (frost < 0.5) {
    const shade = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 0.84);
    shade.addColorStop(0, "rgb(255 255 255 / 0.22)");
    shade.addColorStop(0.5, "rgb(0 0 0 / 0.08)");
    shade.addColorStop(1, "rgb(0 0 0 / 0.6)");
    c.fillStyle = shade;
    c.beginPath();
    c.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = `rgb(255 255 255 / ${0.85 - frost * 0.55})`;
  c.beginPath();
  c.ellipse(-r * 0.4, -r * 0.5, r * 0.24, r * 0.1, -0.68, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(r * 0.45, r * 0.61, r * 0.045, 0, Math.PI * 2);
  c.fill();
}
function paintShadow(c: Ctx, r: number, colour: Rgb) {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, css(colour, 0.8));
  g.addColorStop(1, css(colour, 0));
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
}

/**
 * Used when the browser has no WebGL or no graphics card. Same meaning, simpler glass.
 * Without a card the processor fills every pixel, so each look is painted once and then copied
 * at whole pixels. A turned copy, or one between pixels, takes about four times as long.
 */
export function canvasPainter(canvas: HTMLCanvasElement): Painter | null {
  const c = canvas.getContext("2d");
  if (!c) return null;
  let scale = 1;
  const pictures = new Map<string, HTMLCanvasElement>();
  /** A square picture, `half` pixels from its middle to its edge, painted the first time it is asked for. */
  const picture = (name: string, half: number, paint: (c: Ctx, half: number) => void): HTMLCanvasElement => {
    const key = `${name} ${half}`;
    let p = pictures.get(key);
    if (!p) {
      // The oldest goes first. Dropping all of them would make one slow frame.
      if (pictures.size >= MOST_PICTURES) pictures.delete(pictures.keys().next().value!);
      p = document.createElement("canvas");
      p.width = p.height = half * 2;
      const on = p.getContext("2d")!;
      on.translate(half, half);
      paint(on, half);
      pictures.set(key, p);
    }
    return p;
  };
  const size = (r: number) => Math.max(1, Math.round(r * scale));
  const copy = (p: HTMLCanvasElement, x: number, y: number) => {
    const half = p.width / 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(p, Math.round(x * scale) - half, Math.round(y * scale) - half);
  };
  /** A whole marble, built from its parts: the ball, the turned ribbons, then the light. */
  const marble = (s: Sprite): HTMLCanvasElement => {
    const half = size(s.r), frost = Math.round(s.frost * 20) / 20;
    const base = mix(s.colour, cloud, frost * 0.68), look = `${css(base)} ${frost}`, ribbons = frost < 0.5;
    const turn = ribbons ? ((Math.round((s.angle / (Math.PI * 2) + s.seed) * TURNS) % TURNS) + TURNS) % TURNS : 0;
    return picture(`marble ${look} ${turn}`, half, (on) => {
      on.drawImage(picture(`ball ${look}`, half, (p, r) => paintBall(p, r, base)), -half, -half);
      if (ribbons) {
        on.save();
        on.rotate((turn / TURNS) * Math.PI * 2);
        on.drawImage(picture(`core ${look}`, half, (p, r) => paintCore(p, r, base)), -half, -half);
        on.restore();
      }
      on.drawImage(picture(`light ${frost}`, half, (p, r) => paintLight(p, r, frost)), -half, -half);
    });
  };
  return {
    kind: "canvas",
    resize(width, height, dpr) {
      if (dpr !== scale) pictures.clear();
      scale = dpr;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    },
    draw(sprites) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of sprites) {
        c.globalAlpha = s.alpha;
        if (s.shape === Shape.shadow) {
          copy(picture(`shadow ${css(s.colour)}`, size(s.r), (p, r) => paintShadow(p, r, s.colour)), s.x, s.y);
        } else if (s.shape === Shape.marble) {
          copy(marble(s), s.x, s.y);
        } else {
          c.setTransform(scale, 0, 0, scale, s.x * scale, s.y * scale);
          if (s.shape === Shape.ring) {
            c.beginPath();
            c.arc(0, 0, s.r, 0, Math.PI * 2);
            c.strokeStyle = css(s.colour);
            c.lineWidth = 3;
            c.stroke();
          } else {
            c.rotate(s.angle);
            c.fillStyle = css(s.colour);
            c.fillRect(-s.r * 0.5, -s.r * 0.4, s.r, s.r * 0.8);
          }
        }
      }
      c.globalAlpha = 1;
    },
    destroy() {
      pictures.clear();
    },
  };
}
