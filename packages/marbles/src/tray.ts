import { glass, type GlassColour } from "@keepmarble/ui";
import { canvasPainter } from "./render/canvas";
import { rgb, Shape, type Painter, type Rgb, type Sprite } from "./render/painter";
import { webglPainter } from "./render/webgl";
import { baseRadius, drop, placeAtRest } from "./solver/place";
import { hash, seeded } from "./solver/random";
import { createWorld, MAX_STEPS_PER_FRAME, STEP, step, wake, type Body } from "./solver/world";

export interface Marble {
  id: string;
  title: string;
  /** null: no topic yet, shown as clear glass. */
  colour: GlassColour | null;
  pinned: boolean;
  private: boolean;
  dueToday: boolean;
  /** 0 until the last 72 hours before deletion, then rising to 1. */
  fading: number;
  /** How many notes a bag stands for. 0: this is a single note. */
  bag: number;
}

export interface TrayOptions {
  canvas: HTMLCanvasElement;
  /** Holds the title and the glow. Same size as the canvas, ignores the pointer. */
  overlay: HTMLElement;
  stillness: boolean;
  /** The largest ordinary marble, in px. */
  largest?: number;
  /** Tests only. */
  painter?: "canvas";
  onOpen(id: string): void;
  onDragStart?(id: string): void;
  onDragEnd?(id: string, at: { x: number; y: number }): void;
}

const CLEAR: Rgb = rgb("#9FB8B2");
const SVG = "http://www.w3.org/2000/svg";
const DRAG_AFTER = 6;
const REACH = 120;
/** The front of the shelf, below the marbles, where their light falls. */
const SHELF = 18;
const POINTER_REST_MS = 700;
const SHATTER_MS = 400;
const RIPPLE_MS = 450;
const ROLL_SECONDS = 1.1;

interface Effect {
  start: number;
  ms: number;
  sprites(t: number): Sprite[];
}
const plain = { angle: 0, seed: 0, frost: 0 } as const;

/** The most pixels one picture may have. */
const MOST_PIXELS = 9_000_000;
/**
 * Canvas pixels for each CSS pixel. An ordinary screen gets twice its own number, which the browser then
 * averages, so edges and thin stripes stay clean. A whole multiple keeps them from going soft.
 */
export function sharpness(area: number, dpr: number, kind: Painter["kind"]): number {
  if (kind === "canvas") return Math.min(dpr, 2);
  return dpr < 2 && area * (dpr * 2) ** 2 <= MOST_PIXELS ? dpr * 2 : Math.min(dpr, 3);
}

/** Runs the tray. Draws only while something moves, is on screen and is in a visible tab. */
export class Tray {
  readonly kind: Painter["kind"] | "none";
  private readonly o: TrayOptions;
  private readonly world = createWorld(1, 1);
  private painter: Painter | null;
  private marbles = new Map<string, Marble>();
  private order: string[] = [];
  private started = false;
  private falling = new Set<string>();
  private effects: Effect[] = [];
  private frame = 0;
  private last = 0;
  private debt = 0;
  private onScreen = true;
  private hovered: string | null = null;
  private focused: string | null = null;
  private related: readonly string[] = [];
  private readonly threads = document.createElementNS(SVG, "svg");
  private pointerTimer: ReturnType<typeof setTimeout> | undefined;
  private rolls: { body: Body; x: number; y: number; toX: number; age: number }[] = [];
  private press: { id: string; x: number; y: number; dragging: boolean; vx: number; vy: number; at: number } | null = null;
  private readonly label = document.createElement("p");
  private readonly glows = new Map<string, HTMLElement>();
  private readonly stop = new AbortController();
  private readonly watchers: { disconnect(): void }[] = [];

  constructor(options: TrayOptions) {
    this.o = options;
    this.painter = this.makePainter();
    this.kind = this.painter?.kind ?? "none";
    this.label.className = "marble-title";
    this.label.hidden = true;
    this.threads.setAttribute("class", "marble-threads");
    options.overlay.append(this.threads, this.label);

    const { canvas } = options;
    const signal = this.stop.signal;
    canvas.addEventListener("pointermove", (e) => this.move(e), { signal });
    canvas.addEventListener("pointerdown", (e) => this.down(e), { signal });
    canvas.addEventListener("pointerup", (e) => this.up(e), { signal });
    canvas.addEventListener("pointercancel", () => this.letGo(), { signal });
    canvas.addEventListener("pointerleave", () => this.leave(), { signal });
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.painter = null;
    }, { signal });
    canvas.addEventListener("webglcontextrestored", () => {
      this.painter = this.makePainter();
      this.fit();
    }, { signal });
    document.addEventListener("visibilitychange", () => this.start(), { signal });

    const size = new ResizeObserver(() => this.fit());
    size.observe(options.overlay);
    const seen = new IntersectionObserver(([entry]) => {
      this.onScreen = entry?.isIntersecting ?? true;
      this.start();
    });
    seen.observe(canvas);
    this.watchers.push(size, seen);
  }

  private makePainter(): Painter | null {
    const { canvas, painter } = this.o;
    return (painter === "canvas" ? null : webglPainter(canvas)) ?? canvasPainter(canvas);
  }

  get resting(): boolean {
    return this.frame === 0;
  }
  get painterKind(): string {
    return this.kind;
  }
  /** Where a marble is, in the canvas. For tests and drop animations. */
  where(id: string): { x: number; y: number; r: number } | null {
    const b = this.find(id);
    return b ? { x: b.x, y: b.y, r: b.r } : null;
  }

  setMarbles(list: readonly Marble[]): void {
    const before = this.marbles;
    this.marbles = new Map(list.map((m) => [m.id, m]));
    this.order = list.map((m) => m.id);
    const { world } = this;
    if (world.width <= 1) return;
    const added = list.filter((m) => !before.has(m.id));
    const kept = world.bodies.filter((b) => this.marbles.has(b.id));
    this.rolls = this.rolls.filter((r) => this.marbles.has(r.body.id));
    const removed = kept.length !== world.bodies.length;
    world.bodies = kept;
    if (removed) wake(world);
    // Only a newly saved note falls in. A first view, or many at once, is not news.
    if (!this.started || this.o.stillness || added.length > 3) {
      if (added.length || removed || !this.started) this.placeAll();
    } else {
      for (const m of added) {
        drop(world, m.id, this.radius(m));
        this.falling.add(m.id);
      }
    }
    if (this.hovered && !this.marbles.has(this.hovered)) this.hovered = null;
    if (this.o.stillness) {
      for (const b of world.bodies) if (Math.abs(b.r - this.radius(this.marbles.get(b.id)!)) > 0.1) return this.placeAll();
    }
    this.start(true);
  }

  /** Breaks a marble. Call it before the note leaves the list. */
  shatter(id: string): void {
    const b = this.find(id), m = this.marbles.get(id);
    if (!b || !m || this.o.stillness) return;
    const { x, y, r } = b;
    const rnd = seeded(hash(id));
    const pieces = Array.from({ length: 12 }, () => ({
      way: rnd() * Math.PI * 2, far: r * (0.8 + rnd() * 2), size: r * (0.18 + rnd() * 0.22), spin: (rnd() - 0.5) * 8, seed: rnd(),
    }));
    this.effects.push({
      start: performance.now(), ms: SHATTER_MS,
      sprites: (t) => pieces.map((p) => ({
        ...plain, shape: Shape.shard, colour: this.colour(m), seed: p.seed, r: p.size, angle: p.way + p.spin * t, alpha: 1 - t * t,
        x: x + Math.cos(p.way) * p.far * t, y: y + Math.sin(p.way) * p.far * t + 60 * t * t,
      })),
    });
    this.world.bodies = this.world.bodies.filter((o) => o !== b);
    wake(this.world);
    this.start();
  }

  /** Shows the title of the note that has focus in the list, and threads to related ones. */
  focus(id: string | null, related: readonly string[] = []): void {
    this.focused = id;
    this.related = related;
    this.start(true);
  }

  /**
   * Rolls these marbles to the right edge, where the answer is. Each one is lifted clear
   * of the pile first: a force alone leaves a buried marble where it is.
   */
  roll(ids: readonly string[]): void {
    if (this.o.stillness) return;
    this.endRolls();
    const { width } = this.world;
    let edge = width;
    for (const id of ids) {
      const b = this.find(id);
      if (!b || edge - b.r * 2 < width / 2) continue;
      b.held = true;
      this.rolls.push({ body: b, x: b.x, y: b.y, toX: edge - b.r, age: 0 });
      edge -= b.r * 2.1;
    }
    wake(this.world);
    this.start();
  }
  private endRolls(): void {
    for (const r of this.rolls) r.body.held = false;
    this.rolls = [];
  }
  private carry(seconds: number): void {
    if (!this.rolls.length) return;
    const smooth = (t: number) => t * t * (3 - 2 * t);
    for (const r of this.rolls) {
      r.age += seconds;
      const { body: b } = r;
      const top = Math.min(r.y, b.r + 4);
      const x = r.x + (r.toX - r.x) * smooth(Math.min(1, Math.max(0, r.age / ROLL_SECONDS - 0.2) / 0.8));
      b.angle += (x - b.x) / b.r;
      b.x = x;
      b.y = r.y + (top - r.y) * smooth(Math.min(1, r.age / (ROLL_SECONDS * 0.4)));
      if (r.age >= ROLL_SECONDS) b.held = false;
    }
    this.rolls = this.rolls.filter((r) => r.age < ROLL_SECONDS);
    wake(this.world);
  }

  tilt(x: number, y: number): void {
    if (this.o.stillness) return;
    this.world.gravity = { x: x * 1500, y: y * 1500 };
    wake(this.world);
    this.start();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.pointerTimer);
    this.stop.abort();
    for (const w of this.watchers) w.disconnect();
    this.o.overlay.replaceChildren();
    this.painter?.destroy();
    this.painter = null;
  }

  private find(id: string): Body | undefined {
    return this.world.bodies.find((b) => b.id === id);
  }
  private radius(m: Marble): number {
    // Pinned marbles and bags take more room, so they count for more.
    let room = 0;
    for (const o of this.marbles.values()) room += o.bag ? 2.9 : o.pinned ? 1.8 : 1;
    const base = baseRadius(room, this.world.width, this.world.height, this.o.largest);
    return base * (m.bag ? 1.7 : m.pinned ? 1.35 : 1) * (1 - 0.3 * m.fading);
  }
  private colour(m: Marble): Rgb {
    return m.colour ? rgb(glass[m.colour]) : CLEAR;
  }
  private placeAll(): void {
    this.endRolls();
    placeAtRest(this.world, this.order.map((id) => ({ id, r: this.radius(this.marbles.get(id)!) })));
    this.falling.clear();
    if (this.o.stillness && this.started) this.o.canvas.animate([{ opacity: 0 }, { opacity: 1 }], 150);
    this.started = true;
    this.start(true);
  }
  private fit(): void {
    const { clientWidth: w, clientHeight: h } = this.o.overlay;
    if (!w || !h) return;
    const changed = w !== this.world.width || h - SHELF !== this.world.height;
    this.world.width = w;
    this.world.height = h - SHELF;
    this.painter?.resize(w, h, sharpness(w * h, devicePixelRatio || 1, this.painter.kind));
    if (changed) this.placeAll();
    this.draw(performance.now());
  }

  /** Starts the loop if there is anything to do. `once` asks for at least one drawing. */
  private start(once = false): void {
    if (once && this.world.asleep && !this.frame && this.effects.length === 0) this.draw(performance.now());
    if (this.frame || document.hidden || !this.onScreen || !this.painter || !this.busy()) return;
    this.last = performance.now();
    this.debt = 0;
    this.frame = requestAnimationFrame((t) => this.tick(t));
  }
  private busy(): boolean {
    if (this.effects.length) return true;
    if (this.o.stillness) return false;
    return !this.world.asleep || this.world.bodies.some((b) => this.growing(b));
  }
  private growing(b: Body): boolean {
    const m = this.marbles.get(b.id);
    return m !== undefined && Math.abs(b.r - this.radius(m)) > 0.1;
  }

  private tick(now: number): void {
    this.frame = 0;
    if (document.hidden || !this.onScreen || !this.painter) return;
    const seconds = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    if (!this.o.stillness) {
      let changed = false;
      for (const b of this.world.bodies) {
        const m = this.marbles.get(b.id);
        if (!m || !this.growing(b)) continue;
        const to = this.radius(m);
        b.r += (to - b.r) * Math.min(1, seconds * 9);
        if (Math.abs(b.r - to) <= 0.1) b.r = to;
        changed = true;
      }
      if (changed) wake(this.world);
      this.debt = Math.min(this.debt + seconds, STEP * MAX_STEPS_PER_FRAME);
      while (this.debt >= STEP) {
        this.debt -= STEP;
        const fast = new Map([...this.falling].map((id) => [id, this.find(id)?.vy ?? 0]));
        this.carry(STEP);
        step(this.world);
        for (const [id, vy] of fast) this.landed(id, vy, now);
      }
    }
    this.effects = this.effects.filter((e) => now - e.start < e.ms);
    this.draw(now);
    if (this.busy()) this.frame = requestAnimationFrame((t) => this.tick(t));
  }

  private landed(id: string, before: number, now: number): void {
    const b = this.find(id);
    if (!b) return void this.falling.delete(id);
    if (before < 80 || b.vy > before * 0.5) return;
    this.falling.delete(id);
    const { x, y, r } = b;
    const colour = this.colour(this.marbles.get(id)!);
    this.effects.push({
      start: now, ms: RIPPLE_MS,
      sprites: (t) => [{ ...plain, shape: Shape.ring, colour, x, y, r: r * (1 + t * 1.6), alpha: (1 - t) * 0.8 }],
    });
  }

  private draw(now: number): void {
    if (!this.painter) return;
    const shadows: Sprite[] = [], balls: Sprite[] = [], front: Sprite[] = [];
    const shade = rgb("#000000");
    for (const b of this.world.bodies) {
      const m = this.marbles.get(b.id);
      if (!m) continue;
      shadows.push({ ...plain, shape: Shape.shadow, x: b.x + b.r * 0.12, y: b.y + b.r * 0.3, r: b.r * 1.22, colour: shade, alpha: 0.55 });
      const lift = this.world.height - b.y - b.r;
      if (lift < 40) {
        // Light through the glass lands on the shelf in its colour.
        const near = 1 - lift / 40;
        shadows.push({ ...plain, shape: Shape.shadow, x: b.x + b.r * 0.3, y: this.world.height + 5, r: b.r * 0.95, colour: this.colour(m), alpha: near * (m.private ? 0.25 : 0.6) });
      }
      (m.dueToday || b.held ? front : balls).push({
        shape: Shape.marble, x: b.x, y: b.y, r: b.r, angle: b.angle, colour: this.colour(m), alpha: 1, seed: (hash(b.id) % 997) / 997,
        frost: m.private ? 1 : m.fading * 0.75,
      });
    }
    const extra = this.effects.flatMap((e) => e.sprites(Math.min(1, Math.max(0, (now - e.start) / e.ms))));
    this.painter.draw([...shadows, ...balls, ...front, ...extra]);
    this.drawOverlay();
  }

  private drawOverlay(): void {
    for (const [id, el] of this.glows) {
      const m = this.marbles.get(id);
      if ((m?.dueToday || m?.bag) && this.find(id)) continue;
      el.remove();
      this.glows.delete(id);
    }
    for (const b of this.world.bodies) {
      const m = this.marbles.get(b.id);
      if (!m?.dueToday && !m?.bag) continue;
      let el = this.glows.get(b.id);
      if (!el) {
        el = document.createElement("span");
        el.className = m.bag ? "marble-count" : "marble-glow";
        this.o.overlay.prepend(el);
        this.glows.set(b.id, el);
      }
      const count = m.bag ? String(m.bag) : "";
      if (el.textContent !== count) el.textContent = count;
      // The browser runs the glow, so the canvas can still rest.
      el.style.width = el.style.height = `${b.r * 2}px`;
      el.style.translate = `${b.x - b.r}px ${b.y - b.r}px`;
    }
    this.drawThreads();
    const id = this.press?.dragging ? this.press.id : (this.hovered ?? this.focused);
    const b = id ? this.find(id) : undefined, m = id ? this.marbles.get(id) : undefined;
    this.label.hidden = !b || !m;
    if (!b || !m) return;
    const text = m.private ? "Private note" : m.title;
    if (this.label.textContent !== text) this.label.textContent = text;
    const half = this.label.offsetWidth / 2, tall = this.label.offsetHeight;
    const x = Math.min(Math.max(b.x, half + 4), Math.max(half + 4, this.world.width - half - 4));
    const above = b.y - b.r - 6 - tall;
    this.label.style.translate = `${x - half}px ${above > 2 ? above : b.y + b.r + 6}px`;
  }

  private drawThreads(): void {
    const from = this.focused ? this.find(this.focused) : undefined;
    const to = from ? this.related.flatMap((id) => this.find(id) ?? []) : [];
    while (this.threads.childElementCount > to.length) this.threads.lastElementChild!.remove();
    to.forEach((b, i) => {
      const path = this.threads.children[i] ?? this.threads.appendChild(document.createElementNS(SVG, "path"));
      // Hangs a little, like a real thread, but stays above the shelf.
      const high = Math.min(from!.y, b.y) - 44 - Math.abs(b.x - from!.x) * 0.2;
      path.setAttribute("d", `M${from!.x} ${from!.y}Q${(from!.x + b.x) / 2} ${Math.max(4, high)} ${b.x} ${b.y}`);
    });
  }

  private at(e: PointerEvent): { x: number; y: number } {
    const box = this.o.canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }
  private closest(x: number, y: number, reach: number): string | null {
    let best: string | null = null, gap = reach;
    for (const b of this.world.bodies) {
      const d = Math.hypot(b.x - x, b.y - y) - b.r;
      if (d < gap) {
        gap = d;
        best = b.id;
      }
    }
    return best;
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0) return;
    const { x, y } = this.at(e);
    const id = this.closest(x, y, 8);
    if (id) this.press = { id, x, y, dragging: false, vx: 0, vy: 0, at: e.timeStamp };
  }
  private move(e: PointerEvent): void {
    const { x, y } = this.at(e);
    const p = this.press;
    if (p) {
      const b = this.find(p.id);
      if (!b) return this.letGo();
      if (!p.dragging && Math.hypot(x - p.x, y - p.y) > DRAG_AFTER && !this.marbles.get(p.id)?.bag) {
        p.dragging = true;
        this.o.canvas.setPointerCapture(e.pointerId);
        b.held = true;
        this.world.pointer = null;
        this.o.onDragStart?.(p.id);
      }
      if (!p.dragging) return;
      const dt = Math.max(0.001, (e.timeStamp - p.at) / 1000);
      p.vx = (x - b.x) / dt;
      p.vy = (y - b.y) / dt;
      p.at = e.timeStamp;
      b.x = Math.min(Math.max(x, b.r), this.world.width - b.r);
      b.y = Math.min(Math.max(y, b.r), this.world.height - b.r);
      wake(this.world);
      if (this.o.stillness) this.draw(performance.now());
      return this.start();
    }
    if (e.pointerType !== "mouse") return;
    this.hovered = this.closest(x, y, REACH);
    this.o.canvas.style.cursor = this.closest(x, y, 8) ? "pointer" : "";
    if (this.o.stillness) return this.draw(performance.now());
    this.world.pointer = { x, y };
    wake(this.world);
    this.start();
    // A resting hand should not keep the marbles moving.
    clearTimeout(this.pointerTimer);
    this.pointerTimer = setTimeout(() => {
      this.world.pointer = null;
      wake(this.world);
      this.start();
    }, POINTER_REST_MS);
  }
  private up(e: PointerEvent): void {
    const p = this.press;
    if (!p) return;
    const b = this.find(p.id);
    this.press = null;
    if (!p.dragging) return this.o.onOpen(p.id);
    if (b) {
      b.held = false;
      const speed = Math.hypot(p.vx, p.vy), cap = Math.min(1, 900 / Math.max(speed, 1));
      b.vx = p.vx * cap;
      b.vy = p.vy * cap;
    }
    if (this.o.stillness) this.placeAll();
    else {
      wake(this.world);
      this.start();
    }
    this.o.onDragEnd?.(p.id, { x: e.clientX, y: e.clientY });
  }
  /** The browser took the gesture, for example to scroll. */
  private letGo(): void {
    const p = this.press;
    this.press = null;
    if (!p?.dragging) return;
    const b = this.find(p.id);
    if (b) b.held = false;
    if (this.o.stillness) this.placeAll();
    wake(this.world);
    this.start();
    this.o.onDragEnd?.(p.id, { x: NaN, y: NaN });
  }
  private leave(): void {
    clearTimeout(this.pointerTimer);
    this.hovered = null;
    if (this.press?.dragging) return;
    this.press = null;
    this.world.pointer = null;
    if (!this.o.stillness) wake(this.world);
    this.start(true);
    if (this.o.stillness) this.draw(performance.now());
  }
}

