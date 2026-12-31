const DAY = 86_400_000;

/** How many times fall in each span between neighbouring bounds. */
export function perSpan(times: readonly number[], bounds: readonly number[]): number[] {
  return bounds.slice(1).map((end, i) => times.filter((t) => t >= bounds[i]! && t < end).length);
}

export interface Ageing { id: string; is_private: boolean; is_pinned: boolean; deleted_at: string | null; updated_at: string }
/**
 * One older note to bring back today. The same all day, another tomorrow.
 * Private notes stay out: this shows without being asked for.
 */
export function worthAnotherLook<T extends Ageing>(notes: readonly T[], now: number, day: number, afterDays = 14): T | null {
  const old = notes
    .filter((n) => !n.is_private && !n.is_pinned && !n.deleted_at && now - Date.parse(n.updated_at) > afterDays * DAY)
    .sort((a, b) => a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id));
  return old[day % Math.max(1, Math.min(old.length, 30))] ?? null;
}

/** How long to wait before looking for changes again: short in use, long when quiet or failing. */
export function nextCheck(quiet: number, failures: number, random: number): number {
  const base = failures ? Math.min(20_000 * 2 ** failures, 300_000) : Math.min(20_000 * 2 ** Math.floor(quiet / 3), 120_000);
  // Spread out, so many open apps never ask in the same second.
  return Math.round(base * (0.8 + 0.4 * random));
}
