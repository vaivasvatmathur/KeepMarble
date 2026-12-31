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
          const base = mix(s.colour, cloud, s.frost * 0.68);
          const g = c.createRadialGradient(s.r * 0.3, s.r * 0.4, s.r * 0.1, 0, 0, s.r);
          g.addColorStop(0, css(mix(base, white, 0.35)));
          g.addColorStop(0.6, css(base));
          g.addColorStop(1, css(mix(base, black, 0.6)));
          c.fillStyle = g;
          c.fill();
          if (s.frost < 0.5) {
            c.rotate(s.angle + s.seed * 6.28);
            c.strokeStyle = css(mix(base, white, 0.7), 0.85);
            c.lineWidth = s.r * 0.16;
            c.beginPath();
            c.moveTo(-s.r * 0.6, 0);
            c.bezierCurveTo(-s.r * 0.2, -s.r * 0.6, s.r * 0.2, s.r * 0.6, s.r * 0.6, 0);
            c.stroke();
            c.rotate(-s.angle - s.seed * 6.28);
          }
          c.fillStyle = `rgb(255 255 255 / ${0.8 - s.frost * 0.5})`;
          c.beginPath();
          c.ellipse(-s.r * 0.36, -s.r * 0.46, s.r * 0.2, s.r * 0.13, -0.6, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    },
    destroy() {},
  };
}
