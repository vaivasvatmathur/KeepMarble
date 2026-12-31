import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";

export interface PageDetails {
  title: string | null;
  siteName: string | null;
  summary: string | null;
  canonicalUrl: string;
}

const clean = (text: string | null | undefined, max: number) =>
  text?.replace(/\s+/g, " ").trim().slice(0, max) || null;

/** Reads plain text details from a page. Scripts never run and no HTML is kept. */
export function readPage(html: string, url: string): PageDetails {
  const { document } = parseHTML(html);
  const meta = (name: string) =>
    document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute("content");
  const link = document.querySelector('link[rel="canonical"]')?.getAttribute("href");
  const canonical = link && URL.canParse(link, url) ? new URL(link, url) : null;
  const title = clean(meta("og:title") ?? document.querySelector("title")?.textContent, 500);
  const summary = meta("og:description") ?? meta("description");
  // Readability changes the document, so it runs last.
  const article = summary || !document.documentElement ? null : new Readability(document as unknown as Document).parse();
  return {
    title,
    siteName: clean(meta("og:site_name"), 200) ?? new URL(url).hostname.replace(/^www\./, ""),
    summary: clean(summary ?? article?.excerpt, 500),
    canonicalUrl: canonical && canonical.origin === new URL(url).origin ? canonical.href : url,
  };
}
