import { Code2, FileText, Image as Picture, ListChecks, MessagesSquare, NotebookPen, Play, type LucideIcon } from "lucide-react";
import type { LocalNote } from "@/local/db";

export type Source = "note" | "article" | "video" | "post" | "code" | "picture" | "checklist";
export const sources: Record<Source, { one: string; many: string; icon: LucideIcon }> = {
  note: { one: "Note", many: "Notes", icon: NotebookPen },
  article: { one: "Link", many: "Links", icon: FileText },
  video: { one: "Video", many: "Videos", icon: Play },
  post: { one: "Post", many: "Posts", icon: MessagesSquare },
  code: { one: "Code", many: "Code", icon: Code2 },
  picture: { one: "Picture", many: "Pictures", icon: Picture },
  checklist: { one: "Checklist", many: "Checklists", icon: ListChecks },
};
const sites: [Source, string[]][] = [
  ["video", ["youtube.com", "youtu.be", "vimeo.com", "twitch.tv"]],
  ["post", ["x.com", "twitter.com", "reddit.com", "bsky.app", "threads.net", "mastodon.social", "linkedin.com"]],
  ["code", ["github.com", "gitlab.com", "stackoverflow.com", "npmjs.com"]],
];
export const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : url);

export function sourceOf(n: Pick<LocalNote, "kind" | "url">): Source {
  if (n.kind === "image") return "picture";
  if (n.kind === "checklist") return "checklist";
  if (!n.url) return "note";
  const host = hostOf(n.url);
  return sites.find(([, hosts]) => hosts.some((h) => host === h || host.endsWith(`.${h}`)))?.[0] ?? "article";
}
