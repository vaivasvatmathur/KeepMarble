import { hash, seeded } from "./random";
import { body, runToRest, wake, type World } from "./world";

/** A radius that keeps the tray about 40% full, within limits that stay easy to tap. */
export function baseRadius(count: number, width: number, height: number, largest = 34): number {
  const each = (width * height * 0.4) / Math.max(count, 1);
  return Math.min(largest, Math.max(13, Math.sqrt(each / Math.PI)));
}

/** Puts marbles down in rows from the bottom, first ones on top, then lets them rest. */
export function placeAtRest(world: World, items: readonly { id: string; r: number }[]): void {
  world.bodies = [];
  let x = 0, floor = world.height, tallest = 0;
  for (const { id, r } of [...items].reverse()) {
    if (x + r * 2 > world.width && x > 0) {
      x = 0;
      floor -= tallest;
      tallest = 0;
    }
    const gap = Math.min(r * 0.4, Math.max(0, world.width - x - r * 2)) * seeded(hash(id))();
    world.bodies.push(body(id, x + gap + r, Math.max(r, floor - r), r));
    x += gap + r * 2;
    tallest = Math.max(tallest, r * 2);
  }
  world.bodies.reverse();
  wake(world);
  runToRest(world);
}

/** Adds one marble at the top, to fall in. */
export function drop(world: World, id: string, r: number): void {
  const x = r + seeded(hash(id))() * Math.max(0, world.width - r * 2);
  world.bodies.push(body(id, x, r, r));
  wake(world);
}
