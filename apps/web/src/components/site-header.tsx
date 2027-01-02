import Link from "next/link";
import { ArrowRight, Menu } from "lucide-react";
import { Brand } from "./brand";

const links = [["Demo", "/demo"], ["Tour video", "/tour"], ["Desktop app", "/download"], ["Privacy", "/privacy"]] as const;
/** The same dark glass bar over every public page. */
export function SiteHeader({ at = "" }: { at?: string }) {
  return (
    <header className="site-bar">
      <Link href="/" className="rounded-full"><Brand /></Link>
      <nav aria-label="Main" className="flex items-center gap-1 text-sm font-medium">
        {links.map(([label, href]) => <Link key={href} href={href} aria-current={at === href ? "page" : undefined} className="site-link hidden md:inline-flex">{label}</Link>)}
        <button type="button" popoverTarget="site-menu" aria-label="Menu" className="icon-btn text-[#edf1ef]! md:hidden"><Menu size={20} aria-hidden /></button>
        <Link href="/app" className="btn on-stage-primary rounded-full md:ml-2">Sign in</Link>
      </nav>
      <nav id="site-menu" popover="auto" aria-label="Menu" className="site-menu md:hidden">
        {links.map(([label, href]) => <Link key={href} href={href} aria-current={at === href ? "page" : undefined}>{label}<ArrowRight size={18} aria-hidden /></Link>)}
      </nav>
    </header>
  );
}
