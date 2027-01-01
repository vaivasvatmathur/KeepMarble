import { contrast } from "@keepmarble/ui";
import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import type { LinkFacts, Site } from "@/lib/links";

const over = (colour: string) => (contrast("#FFFFFF", colour) >= 3 ? "#ffffff" : "#111614");

/** The same colour for borders and washes. Nearly black logos would vanish there on a dark page. */
export const glowOf = (colour: string) => (contrast("#000000", colour) < 2.2 ? "#7a8a83" : colour);

/** A glass tile in the site's own colour. Its name is always written beside it. */
export function Tile({ colour, site, icon: Icon, size = "1.625rem" }: { colour: string; site?: Site | undefined; icon?: LucideIcon | undefined; size?: string }) {
  return (
    <span aria-hidden className="tile" style={{ "--tile": colour, "--over": over(colour), "--size": size } as CSSProperties}>
      {site?.path ? <svg viewBox="0 0 24 24" fill="currentColor"><path d={site.path} /></svg> : Icon ? <Icon strokeWidth={2} /> : <svg viewBox="0 0 24 24"><text x="12" y="18" textAnchor="middle" fontSize="17" fontWeight="700" fill="currentColor">{site?.letters}</text></svg>}
    </span>
  );
}

/** Shown as soon as a link is pasted. It comes from the address alone, so it is there at once and works offline. */
export function LinkCard({ link, note }: { link: LinkFacts; note: string }) {
  const { site, what, detail } = link;
  return (
    <div key={site.id} className="link-card" style={{ "--tile": glowOf(site.colour) } as CSSProperties}>
      <Tile colour={site.colour} site={site} size="2.75rem" />
      <p className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{site.name}<span className="font-normal text-quiet"> · {what}</span></span>
        <span className="block truncate text-sm text-quiet">{detail || note}</span>
      </p>
    </div>
  );
}
