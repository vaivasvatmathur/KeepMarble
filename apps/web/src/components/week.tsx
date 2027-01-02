import { glass, type GlassColour } from "@keepmarble/ui";
import type { CSSProperties } from "react";

const MOST = 5;
const long = new Intl.DateTimeFormat("en", { weekday: "long" }), short = new Intl.DateTimeFormat("en", { weekday: "short" });
export interface Day { at: number; colours: (GlassColour | null)[] }

/** One marble for each thing kept that day, in its topic's colour. The words say the same. */
export function Week({ days }: { days: readonly Day[] }) {
  return (
    <ul className="week grid grid-cols-7 gap-1.5 md:gap-3">
      {days.map((d, i) => (
        <li key={d.at} className="flex flex-col items-center gap-2 text-xs text-quiet" style={{ "--day": i } as CSSProperties}>
          <span aria-hidden className="flex h-28 w-full flex-col-reverse items-center gap-1 rounded-control bg-text/5 py-2">
            {d.colours.slice(0, MOST).map((c, n) => <span key={n} className="bead" style={{ "--n": n, "--dot": c ? glass[c] : "var(--edge)" } as CSSProperties} />)}
          </span>
          <span aria-hidden className={i === days.length - 1 ? "font-semibold text-text" : undefined}>{short.format(d.at)}</span>
          <span aria-hidden className="tabular-nums">{d.colours.length || "–"}</span>
          <span className="sr-only">{long.format(d.at)}: {d.colours.length} kept</span>
        </li>
      ))}
    </ul>
  );
}
