import { describe, expect, it } from "vitest";
import { arrange, MAX_MARBLES, type Arrangeable } from "./arrange";

const many = (count: number, topics: number): Arrangeable[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `n${i}`, topic: i % (topics + 1) === 0 ? null : `t${i % (topics + 1)}`, due: i === count - 1, pinned: i === count - 2,
    updated: new Date(1e12 - i * 1000).toISOString(),
  }));

describe("arrange", () => {
  it("puts due notes first, then pinned, then the newest", () => {
    expect(arrange(many(10, 2)).order.slice(0, 3).map((n) => n.id)).toEqual(["n9", "n8", "n0"]);
  });
  it.each([[61, 0], [61, 5], [500, 3], [500, 7], [500, 40]])("shows %i notes with %i topics as at most 60, and loses none", (count, topics) => {
    const { singles, bags, order } = arrange(many(count, topics));
    expect(singles.length + bags.length).toBeLessThanOrEqual(MAX_MARBLES);
    expect(new Set([...singles, ...bags.flatMap((b) => b.items)].map((n) => n.id)).size).toBe(count);
    expect(order).toHaveLength(count);
    expect(new Set(bags.map((b) => b.id)).size).toBe(bags.length);
  });
});
