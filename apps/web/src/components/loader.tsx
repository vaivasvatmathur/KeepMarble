import type { CSSProperties, ReactNode } from "react";

const swirl = "M4.2 15.2C8.600 18.600 10 13.200 12 12s3.600-7 7.800-3.400";
const Marble = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="roller-marble">
    <circle cx="12" cy="12" r="12" fill="var(--glass, #2b7f59)" />
    <path d={swirl} fill="none" stroke="#ffd48a" strokeWidth="3.600" strokeLinecap="round" />
    <path d={swirl} fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.200" strokeLinecap="round" transform="rotate(64 12 12)" />
  </svg>
);

/** A marble rolling to and fro in a bowl, with words that say what it waits for. It appears only if the wait is noticeable. */
export function Loader({ children, big = false }: { children: ReactNode; big?: boolean }) {
  return (
    <div className={`loader ${big ? "loader-big" : ""}`}>
      <span aria-hidden className="bowl"><span className="roller"><Marble /><span className="roller-shine" /></span></span>
      <p>{children}</p>
    </div>
  );
}

/** The whole page is waiting. */
export const Opening = ({ children }: { children: ReactNode }) => (
  <div role="status" className="grid min-h-dvh place-items-center p-6"><Loader big>{children}</Loader></div>
);

/** A small marble spinning inside a button that is busy. The button's own words say what it does. */
export const Spin = () => <span aria-hidden className="spin"><Marble /></span>;

/** Blank notes being written on, until the real ones are read. */
export function BlankNotes() {
  return (
    <div role="status">
      <span className="sr-only">Reading your notes…</span>
      <div aria-hidden className="blank-notes board grid grid-cols-1 gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
        {[-0.8, 0.6, -0.4, 1, -1.1, 0.5].map((tilt, i) => (
          <div key={i} className="paper" style={{ "--tilt": `${tilt}deg`, "--i": i } as CSSProperties}>
            <span className="pin" style={{ "--glass": "#8a9691" } as CSSProperties} />
            <div className="flex h-40 flex-col gap-3.5 px-4 pt-8">{[62, 90, 74].map((w, n) => <span key={w} className="ink" style={{ width: `${w}%`, "--n": n + i * 0.6 } as CSSProperties} />)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
