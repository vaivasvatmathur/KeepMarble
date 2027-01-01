// Writes src/lib/logos.ts: only the logos we use, so the browser never loads the whole collection.
// Run `pnpm --filter @keepmarble/web logos` after changing this list. Logos: simple-icons (CC0).
// The marks belong to their owners; they are used only to show where a link goes.
import { writeFileSync } from "node:fs";
import * as icons from "simple-icons";

const wanted = {
  youtube: "Youtube", x: "X", reddit: "Reddit", github: "Github", gitlab: "Gitlab", vimeo: "Vimeo", twitch: "Twitch", instagram: "Instagram",
  facebook: "Facebook", tiktok: "Tiktok", threads: "Threads", bluesky: "Bluesky", mastodon: "Mastodon", pinterest: "Pinterest", spotify: "Spotify",
  applemusic: "Applemusic", soundcloud: "Soundcloud", medium: "Medium", substack: "Substack", stackoverflow: "Stackoverflow", npm: "Npm", figma: "Figma",
  notion: "Notion", docs: "Googledocs", sheets: "Googlesheets", drive: "Googledrive", maps: "Googlemaps", wikipedia: "Wikipedia", netflix: "Netflix",
  imdb: "Imdb", goodreads: "Goodreads", letterboxd: "Letterboxd", hackernews: "Ycombinator", dev: "Devdotto", dribbble: "Dribbble", behance: "Behance",
  producthunt: "Producthunt", arxiv: "Arxiv", telegram: "Telegram", discord: "Discord", steam: "Steam", quora: "Quora", airbnb: "Airbnb", etsy: "Etsy",
  claude: "Claude", huggingface: "Huggingface", guardian: "Theguardian", nytimes: "Newyorktimes", ted: "Ted", mdn: "Mdnwebdocs",
};
const lines = Object.entries(wanted).map(([id, name]) => {
  const icon = icons[`si${name}`];
  if (!icon) throw new Error(`simple-icons has no ${name}`);
  return `  ${id}: { colour: "#${icon.hex}", path: "${icon.path}" },`;
});
writeFileSync(new URL("../src/lib/logos.ts", import.meta.url), `// Made by scripts/logos.mjs from simple-icons (CC0). Do not edit.
export const logos = {
${lines.join("\n")}
} as const;
export type LogoId = keyof typeof logos;
`);
