import { glass, type GlassColour } from "@keepmarble/ui";
import type { CSSProperties } from "react";

/** A marble in outline, with its twist. */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight">
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden>
        <circle cx="11" cy="11" r="9.25" />
        <path d="M4.6 14.6C8 17.4 9.2 12.8 11 11s3-6.4 6.4-3.6" />
      </svg>
      <span className={compact ? "sr-only" : undefined}>Keepmarble</span>
    </span>
  );
}

/** The topic's colour. The topic's name is always written beside it. */
export const TopicDot = ({ colour }: { colour: GlassColour | null | undefined }) => (
  <span aria-hidden className="dot" style={{ "--dot": colour ? glass[colour] : "var(--edge)" } as CSSProperties} />
);
