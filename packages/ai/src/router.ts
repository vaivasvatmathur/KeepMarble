import type { LanguageModel } from "ai";

export interface Limits {
  requestsPerMinute: number;
  requestsPerDay: number;
  tokensPerMinute: number;
  tokensPerDay: number;
}
export interface Provider {
  id: string;
  model: LanguageModel;
  limits: Limits;
}
interface Use {
  at: number;
  tokens: number;
}

const MINUTE = 60_000, DAY = 86_400_000;

/**
 * Chooses a provider that still has room, in the order given. It counts only what this
 * process sent: another server process may have used some too, so a 429 also closes a provider.
 */
export class Router {
  private readonly uses = new Map<string, Use[]>();
  private readonly closed = new Map<string, number>();

  constructor(
    private readonly providers: readonly Provider[],
    private readonly now: () => number = Date.now,
  ) {}

  /** Those that can take this request, best first. Empty: show passages only. */
  open(tokens: number): Provider[] {
    const now = this.now();
    return this.providers.filter(({ id, limits: l }) => {
      if ((this.closed.get(id) ?? 0) > now) return false;
      const day = (this.uses.get(id) ?? []).filter((u) => Math.floor(u.at / DAY) === Math.floor(now / DAY));
      this.uses.set(id, day);
      const minute = day.filter((u) => now - u.at < MINUTE);
      const sum = (list: Use[]) => list.reduce((total, u) => total + u.tokens, tokens);
      return (
        minute.length < l.requestsPerMinute && day.length < l.requestsPerDay &&
        sum(minute) <= l.tokensPerMinute && sum(day) <= l.tokensPerDay
      );
    });
  }

  /** Counts a request when it starts. Call the result with the real token count at the end. */
  begin(id: string, tokens: number): (real: number | undefined) => void {
    const use = { at: this.now(), tokens };
    this.uses.set(id, [...(this.uses.get(id) ?? []), use]);
    return (real) => {
      if (real) use.tokens = real;
    };
  }

  /** The provider said stop. Without a time from it, waits one minute. */
  close(id: string, retryAfterMs = MINUTE): void {
    this.closed.set(id, this.now() + Math.min(Math.max(retryAfterMs, 1000), DAY));
  }
}

/** Reads "retry-after" in seconds or as a date. */
export function retryAfter(headers: Record<string, string> | undefined, now: number): number | undefined {
  const value = headers?.["retry-after"];
  if (!value) return undefined;
  const ms = /^[\d.]+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isFinite(ms) ? ms : undefined;
}
