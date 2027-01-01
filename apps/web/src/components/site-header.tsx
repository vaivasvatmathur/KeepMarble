import Link from "next/link";
import { Brand } from "./brand";

const links = [["Demo", "/demo"], ["Tour video", "/tour"], ["Privacy", "/privacy"]] as const;
/** The same dark glass bar over every public page. */
export function SiteHeader({ at = "" }: { at?: string }) {
  return (
    <header className="site-bar">
      <Link href="/" className="rounded-full"><Brand /></Link>
      <nav aria-label="Main" className="flex items-center gap-1 text-sm font-medium">
        {links.map(([label, href]) => <Link key={href} href={href} aria-current={at === href ? "page" : undefined} className="site-link hidden sm:inline-flex">{label}</Link>)}
        <Link href="/app" className="btn on-stage-primary ml-2 rounded-full">Sign in</Link>
      </nav>
    </header>
  );
}
