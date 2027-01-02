import type { GlassColour } from "@keepmarble/ui";
import Image, { type StaticImageData } from "next/image";
import amber from "../../../public/glass/amber.webp";
import cherry from "../../../public/glass/cherry.webp";
import cobalt from "../../../public/glass/cobalt.webp";
import leaf from "../../../public/glass/leaf.webp";
import leaving from "../../../public/glass/leaving.webp";
import plum from "../../../public/glass/plum.webp";
import clouded from "../../../public/glass/private.webp";
import tangerine from "../../../public/glass/tangerine.webp";

export type Look = GlassColour | "private" | "leaving";
const pictures: Record<Look, StaticImageData> = { amber, cherry, cobalt, leaf, plum, tangerine, private: clouded, leaving };

/** A still picture of one marble, made by the tray's own renderer (scripts/glass.mjs). Always decoration: the words beside it say the same. */
export const GlassMarble = ({ look, className = "", sizes = "160px", first = false }: { /** Seen as soon as the page opens, so it loads at once. */ first?: boolean; look: Look; className?: string; sizes?: string }) => (
  <Image src={pictures[look]} alt="" aria-hidden draggable={false} loading={first ? "eager" : "lazy"} sizes={sizes} className={`glass ${className}`} />
);
