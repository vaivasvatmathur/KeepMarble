/**
 * Position-based physics for circles in a box. Pure: no clock, no DOM, no Math.random.
 * Units are CSS pixels and seconds; y grows downwards.
 */
export const STEP = 1 / 120;
/** A tenth of a second. Above 10 frames a second, marbles keep real time and never move in slow motion. */
export const MAX_STEPS_PER_FRAME = 12;

const ITERATIONS = 12;
const BOUNCE = 0.35;
/** Slower hits do not bounce. Without this, a resting pile would buzz for ever. */
const BOUNCE_SPEED = 60;
const DAMPING = 1.4;
const SLEEP_SPEED = 4;
const SLEEP_STEPS = 30;
const PUSH_REACH = 120;
const PUSH_FORCE = 800;
const GRAVITY = 1500;

export interface Body {
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** How far it has rolled, in radians. */
  angle: number;
  /** Moved from outside, by a hand or on its way to an answer. Others make room. */
  held: boolean;
}

export interface World {
  width: number;
  height: number;
  bodies: Body[];
  gravity: { x: number; y: number };
  /** A soft push away from this point. */
  pointer: { x: number; y: number } | null;
  asleep: boolean;
  quiet: number;
  /** The lowest energy since the last input. Movement may never exceed it. */
  budget: number;
}

export const createWorld = (width: number, height: number): World => ({
  width,
  height,
  bodies: [],
  gravity: { x: 0, y: GRAVITY },
  pointer: null,
  asleep: false,
  quiet: 0,
  budget: Infinity,
});

/** Call after any change from outside: a drop, a new size, a tilt. */
export function wake(world: World): void {
  world.asleep = false;
  world.quiet = 0;
  world.budget = Infinity;
}

export const body = (id: string, x: number, y: number, r: number): Body => ({
  id, x, y, r, vx: 0, vy: 0, angle: 0, held: false,
});

/** Movement plus height, by weight. Weight is proportional to area. */
export function energy(world: World): number {
  let sum = 0;
  for (const b of world.bodies) {
    const m = b.r * b.r;
    sum += m * (0.5 * (b.vx * b.vx + b.vy * b.vy) - world.gravity.x * b.x - world.gravity.y * b.y);
  }
  return sum;
}

/** Pairs close enough to touch in this step, always in the same order. */
function nearbyPairs({ bodies, width }: World): number[] {
  let reach = 1;
  for (const b of bodies) reach = Math.max(reach, b.r * 2 + 4);
  const columns = Math.max(1, Math.ceil(width / reach)) + 2;
  const cells = new Map<number, number[]>();
  const cellOf = (b: Body) =>
    Math.min(columns - 2, Math.max(0, Math.floor(b.x / reach))) + 1 + (Math.floor(b.y / reach) + 1) * columns;
  const pairs: number[] = [];
  for (let i = 0; i < bodies.length; i++) {
    const cell = cellOf(bodies[i]!);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const j of cells.get(cell + dx + dy * columns) ?? []) {
          const a = bodies[i]!, b = bodies[j]!;
          const near = a.r + b.r + 4;
          if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < near * near) pairs.push(i, j);
        }
      }
    }
    const own = cells.get(cell);
    if (own) own.push(i);
    else cells.set(cell, [i]);
  }
  return pairs;
}

const weightless = (b: Body) => (b.held ? 0 : 1 / (b.r * b.r));

/** Moves the world forward by exactly one STEP. */
export function step(world: World): void {
  if (world.asleep) return;
  const { bodies, width, height, gravity, pointer } = world;

  let input = pointer !== null;
  for (const b of bodies) {
    if (b.held) {
      input = true;
      continue;
    }
    if (pointer) {
      const dx = b.x - pointer.x, dy = b.y - pointer.y;
      const d = Math.hypot(dx, dy);
      // The marble under the pointer stays put, so it can be clicked.
      if (d < PUSH_REACH && d > b.r) {
        const f = (PUSH_FORCE * (1 - d / PUSH_REACH) * STEP) / d;
        b.vx += dx * f;
        b.vy += dy * f;
      }
    }
  }
  world.budget = input ? energy(world) : Math.min(world.budget, energy(world));

  const from = bodies.map((b) => {
    if (!b.held) {
      b.vx += gravity.x * STEP;
      b.vy += gravity.y * STEP;
    }
    const start = { x: b.x, y: b.y, vx: b.held ? 0 : b.vx, vy: b.held ? 0 : b.vy };
    if (!b.held) {
      b.x += b.vx * STEP;
      b.y += b.vy * STEP;
    }
    return start;
  });

  const pairs = nearbyPairs(world);
  const touched = new Uint8Array(pairs.length / 2);
  for (let k = 0; k < ITERATIONS; k++) {
    for (let p = 0; p < pairs.length; p += 2) {
      const a = bodies[pairs[p]!]!, b = bodies[pairs[p + 1]!]!;
      let dx = a.x - b.x, dy = a.y - b.y;
      let d = Math.hypot(dx, dy);
      const overlap = a.r + b.r - d;
      if (overlap <= 0) continue;
      const wa = weightless(a), wb = weightless(b);
      if (wa + wb === 0) continue;
      touched[p / 2] = 1;
      if (d < 1e-6) {
        // Exactly on top of each other: part them sideways, by order.
        dx = 1; dy = 0; d = 1;
      }
      const s = overlap / d / (wa + wb);
      a.x += dx * s * wa;
      a.y += dy * s * wa;
      b.x -= dx * s * wb;
      b.y -= dy * s * wb;
    }
    for (const b of bodies) {
      b.x = Math.min(Math.max(b.x, b.r), Math.max(b.r, width - b.r));
      b.y = Math.min(Math.max(b.y, b.r), Math.max(b.r, height - b.r));
    }
  }

  const calm = Math.exp(-DAMPING * STEP);
  bodies.forEach((b, i) => {
    const f = from[i]!;
    b.angle += (b.x - f.x) / b.r;
    b.vx = b.held ? 0 : ((b.x - f.x) / STEP) * calm;
    b.vy = b.held ? 0 : ((b.y - f.y) / STEP) * calm;
  });

  for (let p = 0; p < pairs.length; p += 2) {
    if (!touched[p / 2]) continue;
    const i = pairs[p]!, j = pairs[p + 1]!;
    const a = bodies[i]!, b = bodies[j]!;
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const nx = (a.x - b.x) / d, ny = (a.y - b.y) / d;
    const hit = (from[i]!.vx - from[j]!.vx) * nx + (from[i]!.vy - from[j]!.vy) * ny;
    if (hit > -BOUNCE_SPEED) continue;
    const now = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    const add = -BOUNCE * hit - now;
    const wa = weightless(a), wb = weightless(b);
    if (add <= 0 || wa + wb === 0) continue;
    a.vx += (nx * add * wa) / (wa + wb);
    a.vy += (ny * add * wa) / (wa + wb);
    b.vx -= (nx * add * wb) / (wa + wb);
    b.vy -= (ny * add * wb) / (wa + wb);
  }
  bodies.forEach((b, i) => {
    if (b.held) return;
    const { vx, vy } = from[i]!;
    if (b.y >= height - b.r && vy > BOUNCE_SPEED) b.vy = -BOUNCE * vy;
    if (b.y <= b.r && vy < -BOUNCE_SPEED) b.vy = -BOUNCE * vy;
    if (b.x <= b.r && vx < -BOUNCE_SPEED) b.vx = -BOUNCE * vx;
    if (b.x >= width - b.r && vx > BOUNCE_SPEED) b.vx = -BOUNCE * vx;
  });

  limitEnergy(world);
  settle(world, from, input);
}

/**
 * Pushing overlaps apart can add energy. Takes it back from speed. If too little is
 * moving, the rest stays owed to the budget and is taken from later steps.
 */
function limitEnergy(world: World): void {
  const extra = energy(world) - world.budget;
  if (extra <= 0) return;
  let moving = 0;
  for (const b of world.bodies) moving += 0.5 * b.r * b.r * (b.vx * b.vx + b.vy * b.vy);
  if (moving <= 0) return;
  const keep = Math.sqrt(Math.max(0, moving - extra) / moving);
  for (const b of world.bodies) {
    b.vx *= keep;
    b.vy *= keep;
  }
}

/** Sleeps once the marbles have hardly moved for a while. Real movement counts, not speed on paper. */
function settle(world: World, from: { x: number; y: number }[], input: boolean): void {
  let speed = 0;
  let fastest = 0;
  world.bodies.forEach((b, i) => {
    const s = Math.hypot(b.x - from[i]!.x, b.y - from[i]!.y) / STEP;
    speed += s;
    fastest = Math.max(fastest, s);
  });
  const still = !input && speed / Math.max(1, world.bodies.length) < SLEEP_SPEED && fastest < SLEEP_SPEED * 5;
  world.quiet = still ? world.quiet + 1 : 0;
  if (world.bodies.length === 0 || world.quiet >= SLEEP_STEPS) {
    world.asleep = true;
    for (const b of world.bodies) b.vx = b.vy = 0;
  }
}

/** Runs until the marbles rest, or the limit. Returns the steps used. */
export function runToRest(world: World, limit = 120 * 12): number {
  let used = 0;
  while (!world.asleep && used < limit) {
    step(world);
    used++;
  }
  return used;
}
