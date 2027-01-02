import type { ReactNode } from "react";
import { GlassMarble, type Look } from "./glass-marble";
import { RisingWords } from "./words";

/** The opening of every public page after the first: the dark shelf, a title, and one marble that stands for the page. */
export const PageTop = ({ title, look, children }: { title: string; look: Look; children?: ReactNode }) => (
  <div id="top" className="stage relative">
    <div className="site-wide relative pt-32 pb-24 md:pt-44 md:pb-32">
      <h1 className="max-w-4xl text-[clamp(2.75rem,7vw,6rem)] leading-[0.98] tracking-[-0.02em]"><RisingWords lines={[title]} /></h1>
      {children && <div className="mt-6 max-w-xl text-lg text-stage-quiet">{children}</div>}
    </div>
    <span className="page-ball"><GlassMarble first look={look} sizes="280px" /></span>
  </div>
);
