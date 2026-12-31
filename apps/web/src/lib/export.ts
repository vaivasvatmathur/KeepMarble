import type { LocalNote } from "@/local/db";
import { nameOf } from "./marble-of";

export const toJson = (notes: readonly LocalNote[], now: string) => JSON.stringify({ app: "keepmarble", version: 1, exportedAt: now,
  notes: notes.map(({ marks, ...n }) => ({ ...n, topic: marks?.topic?.name ?? null })) }, null, 2);

export const toMarkdown = (notes: readonly LocalNote[]) => notes.map((n) => [
  `# ${nameOf(n).replace(/\s+/g, " ")}`,
  [n.created_at.slice(0, 10), n.marks?.topic?.name, n.is_pinned && "Pinned", n.is_private && "Private", n.deleted_at && "In the bin"].filter(Boolean).join(" · "),
  n.url ? `<${n.url}>` : "", n.body_text || n.summary || "",
].filter(Boolean).join("\n\n")).join("\n\n---\n\n") + "\n";

export function download(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
