import { parseHTML } from "linkedom";
import type { PageDetails } from "./read-page";

const services = [
  { hosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"], name: "YouTube", api: "https://www.youtube.com/oembed?format=json&url=" },
  { hosts: ["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"], name: "X", api: "https://publish.x.com/oembed?omit_script=1&dnt=1&url=" },
  { hosts: ["reddit.com", "www.reddit.com", "old.reddit.com"], name: "Reddit", api: "https://www.reddit.com/oembed?url=" },
  { hosts: ["vimeo.com", "www.vimeo.com"], name: "Vimeo", api: "https://vimeo.com/api/oembed.json?url=" },
];
const serviceOf = (url: string) => services.find((s) => s.hosts.includes(new URL(url).hostname));

/** The public address where a service describes one of its own pages. */
export function embedAddress(url: string): string | null {
  const service = serviceOf(url);
  return service && new URL(url).pathname.length > 1 ? service.api + encodeURIComponent(url) : null;
}

const clean = (text: unknown, max: number) => (typeof text === "string" && text.replace(/\s+/g, " ").trim().slice(0, max)) || null;
/** Keeps words only. The HTML in the reply is read for its text and thrown away. */
export function readEmbed(json: string, url: string): PageDetails {
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(json) as Record<string, unknown>;
  } catch {
    // A broken reply still leaves the link and the service's name.
  }
  const post = typeof data.html === "string" ? parseHTML(`<html><body>${data.html}</body></html>`).document.querySelector("blockquote p")?.textContent : null;
  const author = clean(data.author_name, 100), words = clean(post, 500);
  return {
    title: clean(data.title, 500) ?? (author && words ? `${author}: ${words.slice(0, 80)}${words.length > 80 ? "…" : ""}` : author),
    siteName: serviceOf(url)?.name ?? null,
    summary: words ?? (author ? `By ${author}` : null),
    canonicalUrl: url,
  };
}
