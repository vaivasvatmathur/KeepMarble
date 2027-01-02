import Link from "next/link";
import { Wordmark } from "./wordmark";

const columns = [
  ["Product", [["Demo", "/demo"], ["Tour video", "/tour"], ["Desktop app", "/download"]]],
  ["Get started", [["Save a thought", "/app"], ["Sign in", "/sign-in"]]],
  ["Your data", [["Privacy", "/privacy"]]],
] as const;

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 pt-16 pb-6 md:px-8 md:pt-24">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-[3fr_4fr]">
          <div>
            <p className="display text-4xl md:text-5xl">Small notes.<br />A clearer head.</p>
            <p className="mt-5 max-w-sm text-quiet">A home for the things you’d hate to forget. Save them in a second, and ask for them later.</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map(([name, links]) => (
              <div key={name}>
                <p className="text-sm text-quiet">{name}</p>
                <ul className="mt-3">{links.map(([label, href]) => <li key={href}><Link href={href} className="inline-block py-1.5 hover:underline">{label}</Link></li>)}</ul>
              </div>
            ))}
          </nav>
        </div>
        <Wordmark className="mt-14 md:mt-20" />
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-5 text-sm text-quiet">
          <p>© {new Date().getFullYear()} Keepmarble</p>
          <p>Free, with no ads and no trackers</p>
          <a href="#top" className="py-2 hover:underline">Back to top ↑</a>
        </div>
      </div>
    </footer>
  );
}
