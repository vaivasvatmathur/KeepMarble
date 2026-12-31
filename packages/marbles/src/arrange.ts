export interface Arrangeable {
  id: string;
  topic: string | null;
  due: boolean;
  pinned: boolean;
  updated: string;
}
export interface Bag<T> {
  id: string;
  topic: string | null;
  items: T[];
}
export const MAX_MARBLES = 60;
const MAX_BAGS = 8;

/**
 * Decides which notes get their own marble. Due notes come first, then pinned, then the
 * newest. The rest go into one bag per topic. `order` is the order of the list beside the tray.
 */
export function arrange<T extends Arrangeable>(items: readonly T[], limit = MAX_MARBLES): { singles: T[]; bags: Bag<T>[]; order: T[] } {
  const order = [...items].sort(
    (a, b) =>
      Number(b.due) - Number(a.due) || Number(b.pinned) - Number(a.pinned) ||
      b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id),
  );
  if (order.length <= limit) return { singles: order, bags: [], order };
  const topics = new Set(order.map((n) => n.topic));
  const singles = order.slice(0, limit - Math.min(topics.size, MAX_BAGS));
  const groups = new Map<string | null, T[]>();
  for (const n of order.slice(singles.length)) groups.set(n.topic, [...(groups.get(n.topic) ?? []), n]);
  const sorted = [...groups].sort((a, b) => b[1].length - a[1].length);
  // With many topics, the smallest share the bag for notes without one.
  const own = sorted.length > MAX_BAGS ? sorted.filter(([t]) => t !== null).slice(0, MAX_BAGS - 1) : sorted;
  const rest = sorted.filter((g) => !own.includes(g)).flatMap(([, list]) => list);
  const bags = own.map(([topic, list]) => ({ id: `bag:${topic ?? ""}`, topic, items: list }));
  if (rest.length) bags.push({ id: "bag:", topic: null, items: rest });
  return { singles, bags, order: [...singles, ...bags.flatMap((b) => b.items)] };
}
