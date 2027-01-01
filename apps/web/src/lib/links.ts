import { glass } from "@keepmarble/ui";
import { logos, type LogoId } from "./logos";
import { hostOf } from "./source";

export interface Site { id: string; name: string; colour: string; path?: string; letters?: string }
export interface LinkFacts { site: Site; what: string; detail: string }

/** Names and addresses. A site without a logo in our set gets a tile with its letters. */
const known: Record<string, { name: string; hosts: string[]; colour?: string; letters?: string }> = {
  youtube: { name: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  x: { name: "X", hosts: ["x.com", "twitter.com"] },
  reddit: { name: "Reddit", hosts: ["reddit.com", "redd.it"] },
  github: { name: "GitHub", hosts: ["github.com"] },
  docs: { name: "Google Docs", hosts: ["docs.google.com"] },
  sheets: { name: "Google Sheets", hosts: [] },
  drive: { name: "Google Drive", hosts: ["drive.google.com"] },
  maps: { name: "Google Maps", hosts: ["maps.google.com", "maps.app.goo.gl"] },
  linkedin: { name: "LinkedIn", hosts: ["linkedin.com", "lnkd.in"], colour: "#0A66C2", letters: "in" },
  amazon: { name: "Amazon", hosts: ["amazon.com", "amazon.in", "amazon.co.uk", "amazon.de", "amzn.to", "amzn.in"], colour: "#232F3E", letters: "a" },
  instagram: { name: "Instagram", hosts: ["instagram.com"] }, facebook: { name: "Facebook", hosts: ["facebook.com", "fb.watch"] },
  tiktok: { name: "TikTok", hosts: ["tiktok.com"] }, threads: { name: "Threads", hosts: ["threads.net", "threads.com"] },
  bluesky: { name: "Bluesky", hosts: ["bsky.app"] }, mastodon: { name: "Mastodon", hosts: ["mastodon.social", "mastodon.online"] },
  pinterest: { name: "Pinterest", hosts: ["pinterest.com", "pin.it"] }, spotify: { name: "Spotify", hosts: ["spotify.com", "spotify.link"] },
  applemusic: { name: "Apple Music", hosts: ["music.apple.com"] }, soundcloud: { name: "SoundCloud", hosts: ["soundcloud.com"] },
  vimeo: { name: "Vimeo", hosts: ["vimeo.com"] }, twitch: { name: "Twitch", hosts: ["twitch.tv"] }, netflix: { name: "Netflix", hosts: ["netflix.com"] },
  medium: { name: "Medium", hosts: ["medium.com"] }, substack: { name: "Substack", hosts: ["substack.com"] },
  gitlab: { name: "GitLab", hosts: ["gitlab.com"] }, stackoverflow: { name: "Stack Overflow", hosts: ["stackoverflow.com"] }, npm: { name: "npm", hosts: ["npmjs.com"] },
  figma: { name: "Figma", hosts: ["figma.com"] }, notion: { name: "Notion", hosts: ["notion.so", "notion.site", "notion.com"] },
  wikipedia: { name: "Wikipedia", hosts: ["wikipedia.org"] }, imdb: { name: "IMDb", hosts: ["imdb.com"] },
  goodreads: { name: "Goodreads", hosts: ["goodreads.com"] }, letterboxd: { name: "Letterboxd", hosts: ["letterboxd.com", "boxd.it"] },
  hackernews: { name: "Hacker News", hosts: ["news.ycombinator.com"] }, dev: { name: "DEV", hosts: ["dev.to"] },
  dribbble: { name: "Dribbble", hosts: ["dribbble.com"] }, behance: { name: "Behance", hosts: ["behance.net"] }, producthunt: { name: "Product Hunt", hosts: ["producthunt.com"] },
  arxiv: { name: "arXiv", hosts: ["arxiv.org"] }, telegram: { name: "Telegram", hosts: ["t.me"] }, discord: { name: "Discord", hosts: ["discord.com", "discord.gg"] },
  steam: { name: "Steam", hosts: ["steampowered.com", "steamcommunity.com"] }, quora: { name: "Quora", hosts: ["quora.com"] },
  airbnb: { name: "Airbnb", hosts: ["airbnb.com", "airbnb.co.in"] }, etsy: { name: "Etsy", hosts: ["etsy.com"] }, claude: { name: "Claude", hosts: ["claude.ai"] },
  huggingface: { name: "Hugging Face", hosts: ["huggingface.co"] }, guardian: { name: "The Guardian", hosts: ["theguardian.com"] },
  nytimes: { name: "The New York Times", hosts: ["nytimes.com"] }, ted: { name: "TED", hosts: ["ted.com"] }, mdn: { name: "MDN", hosts: ["developer.mozilla.org"] },
};
const byHost = new Map(Object.entries(known).flatMap(([id, { hosts }]) => hosts.map((h) => [h, id] as const)));
const colours = Object.values(glass);

/** From an id as the filter bar stores it: one of ours, or a plain address such as example.com. */
export function siteById(id: string): Site {
  const site = Object.hasOwn(known, id) ? known[id] : undefined;
  if (site) {
    const logo = Object.hasOwn(logos, id) ? logos[id as LogoId] : undefined;
    return { id, name: site.name, colour: site.colour ?? logo?.colour ?? glass.leaf, ...(logo ? { path: logo.path } : {}), ...(site.letters ? { letters: site.letters } : {}) };
  }
  let sum = 0;
  for (const c of id) sum = (sum * 31 + c.charCodeAt(0)) % 9973;
  return { id, name: id, colour: colours[sum % colours.length]!, letters: (/[\p{L}\p{N}]/u.exec(id)?.[0] ?? "•").toUpperCase() };
}
export const knownSites = Object.keys(known);

/** The longest matching address wins, so docs.google.com is not just google.com. */
export function siteIdOf(url: string): string {
  const host = hostOf(url).toLowerCase(), parts = host.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const id = byHost.get(parts.slice(i).join("."));
    if (id) return id;
  }
  return host;
}

const clean = (s = "") => {
  try { return decodeURIComponent(s).replace(/[_+]/g, " ").trim(); } catch { return s; }
};
type Said = [what: string, detail?: string | undefined];
/** What the address itself says. Nothing is fetched, so this works offline and for private notes. */
const readers: Record<string, (path: string[], u: URL) => Said | undefined> = {
  youtube: ([a = "", b = ""], u) => a === "shorts" ? ["Short"] : a === "playlist" ? ["Playlist"] : a === "live" ? ["Live video"] : a.startsWith("@") ? ["Channel", a]
    : a === "channel" || a === "c" ? ["Channel", clean(b)] : a === "watch" || u.hostname.endsWith("youtu.be") ? ["Video"] : undefined,
  x: ([who, kind]) => kind === "status" && who ? ["Post", who === "i" ? "" : `@${who}`] : who && !kind ? ["Profile", `@${who}`] : undefined,
  reddit: ([r, name, kind]) => r === "r" && name ? [kind === "comments" ? "Post" : "Community", `r/${name}`] : r === "user" || r === "u" ? ["Profile", `u/${name}`] : undefined,
  github: ([owner, repo, kind, n]) => !owner ? undefined : !repo ? ["Profile", owner]
    : [kind === "issues" && n ? `Issue ${n}` : kind === "pull" && n ? `Pull request ${n}` : kind === "blob" ? "File" : kind === "releases" ? "Releases" : "Repository", `${owner}/${repo}`],
  gitlab: ([owner, repo]) => owner && repo ? ["Repository", `${owner}/${repo}`] : undefined,
  docs: ([kind]) => kind === "presentation" ? ["Slides"] : kind === "forms" ? ["Form"] : ["Document"],
  sheets: () => ["Spreadsheet"],
  drive: ([a, b]) => [a === "drive" && b === "folders" ? "Folder" : "File"],
  maps: () => ["Place"],
  spotify: (path) => {
    const [kind = ""] = path.filter((p) => !p.startsWith("intl-"));
    return { track: ["Song"], album: ["Album"], playlist: ["Playlist"], artist: ["Artist"], episode: ["Podcast episode"], show: ["Podcast"] }[kind] as Said | undefined;
  },
  wikipedia: ([w, title]) => w === "wiki" && title ? ["Article", clean(title)] : undefined,
  linkedin: ([kind, who]) => kind === "in" ? ["Profile", clean(who)] : kind === "company" ? ["Company", clean(who)] : kind === "jobs" ? ["Job"] : kind === "posts" || kind === "feed" ? ["Post"] : undefined,
  instagram: ([a]) => a === "p" ? ["Post"] : a === "reel" || a === "reels" ? ["Reel"] : a ? ["Profile", `@${a}`] : undefined,
  tiktok: ([who = "", kind]) => kind === "video" ? ["Video", who] : who.startsWith("@") ? ["Profile", who] : undefined,
  bluesky: ([a, who, kind]) => a === "profile" ? [kind === "post" ? "Post" : "Profile", who] : undefined,
  threads: ([who, kind]) => who?.startsWith("@") ? [kind === "post" ? "Post" : "Profile", who] : undefined,
  stackoverflow: ([a, , title]) => a === "questions" ? ["Question", clean(title).replaceAll("-", " ")] : undefined,
  npm: ([a, ...name]) => a === "package" ? ["Package", clean(name.join("/"))] : undefined,
  medium: () => ["Story"], substack: () => ["Newsletter"], vimeo: () => ["Video"], twitch: () => ["Stream"], ted: () => ["Talk"], arxiv: () => ["Paper"],
  figma: () => ["Design"], notion: () => ["Page"], hackernews: () => ["Discussion"], goodreads: () => ["Book"], letterboxd: () => ["Film"], amazon: () => ["Product"],
  airbnb: () => ["Stay"], etsy: () => ["Product"], guardian: () => ["Article"], nytimes: () => ["Article"], soundcloud: () => ["Track"],
};

export function readLink(url: string): LinkFacts | null {
  if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) return null;
  const u = new URL(url), path = u.pathname.split("/").filter(Boolean);
  let id = siteIdOf(url);
  if (id === "docs" && path[0] === "spreadsheets") id = "sheets";
  if (/(^|\.)google\.[a-z.]+$/.test(u.hostname) && path[0] === "maps") id = "maps";
  const site = siteById(id), [what, detail] = (Object.hasOwn(readers, id) ? readers[id]!(path, u) : undefined) ?? [/\.pdf$/i.test(u.pathname) ? "PDF" : "Link"];
  return { site, what, detail: (detail ?? "").slice(0, 120) };
}
