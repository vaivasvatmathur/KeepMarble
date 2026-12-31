import { describe, expect, it } from "vitest";
import { baseRadius, drop, placeAtRest } from "./place";
import { seeded } from "./random";
import { body, createWorld, energy, runToRest, step, wake, type World } from "./world";

const sizes = [[328, 280], [720, 320], [1000, 380]] as const;
const counts = [1, 2, 7, 30, 60];

function worst(world: World) {
  let overlap = 0, outside = 0;
  world.bodies.forEach((a, i) => {
    outside = Math.max(outside, a.r - a.x, a.r - a.y, a.x + a.r - world.width, a.y + a.r - world.height);
    for (const b of world.bodies.slice(i + 1)) overlap = Math.max(overlap, a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y));
  });
  return { overlap, outside };
}
/** Marbles thrown in at random, so they collide hard. */
function thrown(count: number, width: number, height: number, seed: number): World {
  const rnd = seeded(seed);
  const world = createWorld(width, height);
  const r = baseRadius(count, width, height);
  placeAtRest(world, Array.from({ length: count }, (_, i) => ({ id: `m${i}`, r: i % 6 === 0 ? r * 1.35 : r })));
  for (const b of world.bodies) {
    b.vx = (rnd() - 0.5) * 1600;
    b.vy = (rnd() - 0.7) * 1200;
  }
  wake(world);
  return world;
}
const cases = sizes.flatMap(([w, h]) => counts.flatMap((n) => [1, 2, 3].map((seed) => ({ n, w, h, seed }))));

describe("solver", () => {
  it.each(cases)("$n marbles in $w x $h, seed $seed: rests, no overlap, no escape, no new energy", ({ n, w, h, seed }) => {
    const world = thrown(n, w, h, seed);
    let lowest = energy(world);
    // Allows for parting overlaps: the whole pile may sit 0.01 px high, and never more.
    const slack = 0.01 * world.gravity.y * world.bodies.reduce((sum, b) => sum + b.r * b.r, 0);
    for (let i = 0; i < 120 * 12 && !world.asleep; i++) {
      step(world);
      const now = energy(world);
      expect(now - lowest).toBeLessThanOrEqual(slack);
      lowest = Math.min(lowest, now);
      expect(worst(world).outside).toBeLessThanOrEqual(1e-6);
    }
    expect(world.asleep).toBe(true);
    expect(worst(world).overlap).toBeLessThanOrEqual(0.5);
  });

  it("gives the same positions for the same input", () => {
    const run = () => {
      const world = thrown(60, 720, 320, 9);
      runToRest(world);
      return world.bodies.map((b) => [b.x, b.y, b.angle]);
    };
    expect(run()).toEqual(run());
  });

  it("bounces once dropped, then rests on the floor", () => {
    const world = createWorld(400, 300);
    drop(world, "a", 20);
    let up = false;
    for (let i = 0; i < 1000 && !world.asleep; i++) {
      step(world);
      up ||= world.bodies[0]!.vy < -50;
    }
    expect(up).toBe(true);
    expect(world.bodies[0]!.y).toBeCloseTo(280, 1);
    expect(world.asleep).toBe(true);
  });

  it("pushes marbles away from the pointer, only within 120 px", () => {
    const world = createWorld(800, 300);
    world.bodies = [body("near", 300, 280, 20), body("far", 600, 280, 20)];
    world.pointer = { x: 260, y: 280 };
    for (let i = 0; i < 20; i++) step(world);
    expect(world.bodies[0]!.x).toBeGreaterThan(302);
    expect(world.bodies[1]!.x).toBeCloseTo(600, 3);
  });

  it("does not move a held marble", () => {
    const world = createWorld(400, 300);
    world.bodies = [body("held", 200, 100, 20), body("other", 205, 60, 20)];
    world.bodies[0]!.held = true;
    for (let i = 0; i < 240; i++) step(world);
    expect([world.bodies[0]!.x, world.bodies[0]!.y]).toEqual([200, 100]);
    expect(world.bodies[1]!.y).toBeCloseTo(280, 0);
  });

  it("parts marbles that start in the same spot", () => {
    const world = createWorld(400, 300);
    world.bodies = [body("a", 200, 280, 20), body("b", 200, 280, 20)];
    runToRest(world);
    expect(worst(world).overlap).toBeLessThanOrEqual(0.5);
  });

  it("does nothing while asleep", () => {
    const world = thrown(10, 400, 300, 1);
    runToRest(world);
    const before = structuredClone(world.bodies);
    step(world);
    expect(world.bodies).toEqual(before);
  });
});
