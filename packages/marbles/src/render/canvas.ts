import { Shape, type Painter, type Rgb } from "./painter";

const css = ([r, g, b]: Rgb, a = 1) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${a})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as unknown as Rgb;
const white: Rgb = [1, 1, 1], black: Rgb = [0, 0, 0], cloud: Rgb = [0.86, 0.9, 0.89];

/** Used when the browser has no WebGL. Same meaning, simpler glass. */
export function canvasPainter(canvas: HTMLCanvasElement): Painter | null {
  const c = canvas.getContext("2d");
  if (!c) return null;
  let scale = 1;
  return {
    kind: "canvas",
    resize(width, height, dpr) {
      scale = dpr;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    },
    draw(sprites) {
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of sprites) {
        c.save();
        c.translate(s.x, s.y);
        c.globalAlpha = s.alpha;
        c.beginPath();
        c.arc(0, 0, s.r, 0, Math.PI * 2);
        if (s.shape === Shape.shadow) {
          const g = c.createRadialGradient(0, 0, 0, 0, 0, s.r);
          g.addColorStop(0, css(s.colour, 0.8));
          g.addColorStop(1, css(s.colour, 0));
          c.fillStyle = g;
          c.fill();
        } else if (s.shape === Shape.ring) {
          c.strokeStyle = css(s.colour);
          c.lineWidth = 3;
          c.stroke();
        } else if (s.shape === Shape.shard) {
          c.rotate(s.angle);
          c.fillStyle = css(s.colour);
          c.fillRect(-s.r * 0.5, -s.r * 0.4, s.r, s.r * 0.8);
        } else {
          const base = mix(s.colour, cloud, s.frost * 0.68), { r } = s;
          const ball = c.createRadialGradient(r * 0.35, r * 0.5, r * 0.1, 0, 0, r);
          ball.addColorStop(0, css(mix(base, white, 0.25)));
          ball.addColorStop(0.7, css(mix(base, black, 0.35)));
          ball.addColorStop(0.9, css(mix(base, black, 0.5)));
          ball.addColorStop(1, css(mix(base, white, 0.2)));
          c.fillStyle = ball;
          c.fill();
          if (s.frost < 0.5) {
            // The ribbon core: curved bands across a smaller ball, then its light and shade.
            c.save();
            c.beginPath();
            c.arc(0, 0, r * 0.82, 0, Math.PI * 2);
            c.clip();
            c.rotate(s.angle + s.seed * 6.28);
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
            c.rotate(-s.angle - s.seed * 6.28);
            const shade = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 0.84);
            shade.addColorStop(0, "rgb(255 255 255 / 0.22)");
            shade.addColorStop(0.5, "rgb(0 0 0 / 0.08)");
            shade.addColorStop(1, "rgb(0 0 0 / 0.6)");
            c.fillStyle = shade;
            c.fillRect(-r, -r, r * 2, r * 2);
            c.restore();
          }
          c.fillStyle = `rgb(255 255 255 / ${0.85 - s.frost * 0.55})`;
          c.beginPath();
          c.ellipse(-r * 0.4, -r * 0.5, r * 0.24, r * 0.1, -0.68, 0, Math.PI * 2);
          c.fill();
          c.beginPath();
          c.arc(r * 0.45, r * 0.61, r * 0.045, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    },
    destroy() {},
  };
}
