import { glass, type GlassColour } from "@keepmarble/ui";
import type { CSSProperties } from "react";

/** A glass marble, with its twist. */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-display text-[1.375rem] leading-none">
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" strokeLinecap="round" aria-hidden className="brand-ball">
        <circle cx="13" cy="13" r="12.5" fill="#1c5b43" />
        <circle cx="13" cy="13" r="10.4" fill="#2f9a6f" />
        <path d="M4.4 17.8C8.600 21 10.600 15.600 13 13s4-8.400 8.600-4.800" stroke="#14452f" strokeWidth="7" />
        <path d="M4.600 17.400C8.600 20.200 10.800 15.400 13 13s4-7.800 8.400-4.400" stroke="#fdf6e3" strokeWidth="3.600" />
        <path d="M6.200 11.400C8 12 10 9.600 12.200 5.600M14 20.600c2.200-3.400 4-6 6.200-5.800" stroke="#e7b04a" strokeWidth="1.500" />
        <circle cx="13" cy="13" r="11.700" stroke="#8fd6b6" strokeOpacity="0.55" strokeWidth="1" />
        <ellipse cx="8.800" cy="7" rx="3.200" ry="1.700" transform="rotate(-36 8.800 7)" fill="#fff" fillOpacity="0.92" />
      </svg>
      <span className={compact ? "sr-only" : undefined}>Keepmarble</span>
    </span>
  );
}

/** The topic's colour. The topic's name is always written beside it. */
export const TopicDot = ({ colour }: { colour: GlassColour | null | undefined }) => (
  <span aria-hidden className="dot" style={{ "--dot": colour ? glass[colour] : "var(--edge)" } as CSSProperties} />
);
