"use client";
import { glass } from "@keepmarble/ui";
import { useEffect, useRef } from "react";

const WORD = "keepmarble", RATIO = 0.235;
const colours = [glass.cobalt, glass.leaf, glass.amber, glass.tangerine, glass.cherry, glass.plum];
const at = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
function colourAt(part: number): string {
  const f = Math.min(0.9999, Math.max(0, part)) * (colours.length - 1), i = Math.floor(f), t = f - i;
  return `rgb(${[1, 3, 5].map((c) => Math.round(at(colours[i]!, c) * (1 - t) + at(colours[i + 1]!, c) * t)).join(" ")})`;
}

/** The name, laid out in marbles. Near the pointer they swell. It draws only while something changes. */
export function Wordmark({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, ctx = canvas.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let beads: { x: number; y: number; colour: string; heat: number }[] = [];
    let cell = 8, frame = 0, width = 0, pointer: { x: number; y: number } | null = null;
    const draw = () => {
      frame = 0;
      ctx.clearRect(0, 0, width, width * RATIO);
      let busy = false;
      for (const b of beads) {
        const near = pointer ? Math.max(0, 1 - Math.hypot(b.x - pointer.x, b.y - pointer.y) / (cell * 9)) : 0;
        b.heat += (near - b.heat) * (near > b.heat ? 0.35 : 0.08);
        if (Math.abs(near - b.heat) > 0.01) busy = true;
        const r = cell * (0.41 + 0.16 * b.heat);
        ctx.globalAlpha = 0.5 + 0.5 * b.heat;
        ctx.fillStyle = b.colour;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, 7);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(b.x - r * 0.3, b.y - r * 0.34, r * 0.24, 0, 7);
        ctx.fill();
      }
      if (busy) frame = requestAnimationFrame(draw);
    };
    const ask = () => { frame ||= requestAnimationFrame(draw); };
    const lay = () => {
      const next = canvas.clientWidth;
      if (!next || next === width) return;
      width = next;
      const height = width * RATIO, dpr = Math.min(2, devicePixelRatio);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // The letters are drawn once out of sight, and a marble goes wherever there is ink.
      const ink = new OffscreenCanvas(Math.ceil(width), Math.ceil(height)).getContext("2d", { willReadFrequently: true })!;
      const font = (px: number) => `700 ${px}px ${getComputedStyle(canvas).fontFamily}`;
      ink.font = font(100);
      const size = ink.measureText(WORD), px = (100 * width * 0.995) / (size.actualBoundingBoxLeft + size.actualBoundingBoxRight);
      ink.font = font(px);
      const real = ink.measureText(WORD);
      ink.fillText(WORD, real.actualBoundingBoxLeft, (height + real.actualBoundingBoxAscent - real.actualBoundingBoxDescent) / 2);
      const { data, width: w, height: h } = ink.getImageData(0, 0, Math.ceil(width), Math.ceil(height));
      cell = Math.max(3.5, width / 138);
      beads = [];
      for (let y = cell / 2; y < h; y += cell) for (let x = cell / 2; x < w; x += cell)
        if (data[(Math.floor(y) * w + Math.floor(x)) * 4 + 3]! > 110) beads.push({ x, y, colour: colourAt(x / width), heat: 0 });
      ask();
    };
    const move = (e: PointerEvent) => {
      if (still.matches) return;
      pointer = { x: e.offsetX, y: e.offsetY };
      ask();
    };
    const leave = () => { pointer = null; ask(); };
    const size = new ResizeObserver(lay);
    void document.fonts.ready.then(() => size.observe(canvas));
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
    return () => {
      size.disconnect();
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
    };
  }, []);
  return <canvas ref={ref} aria-hidden className={`block w-full ${className}`} style={{ aspectRatio: 1 / RATIO }} />;
}
