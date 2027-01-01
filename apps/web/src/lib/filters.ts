import { glass } from "@keepmarble/ui";
import { AlarmClock, LayoutGrid, Link2, Lock, Pin, Quote, type LucideIcon } from "lucide-react";
import type { LocalNote } from "@/local/db";
import { knownSites, readLink, siteById, type Site } from "./links";
import { sourceOf, sources, type Source } from "./source";

/**
 * One choice on the filter bar, kept as text: "all", "pinned", "reminder", "private", "links",
 * "kind:video", "site:github", "site:example.com" or "words:recipe".
 */
export type FilterId = string;
export interface Filter { id: FilterId; name: string; colour: string; icon?: LucideIcon; site?: Site; test: (n: LocalNote) => boolean }

const fixed: Record<string, Omit<Filter, "id">> = {
  all: { name: "Everything", colour: glass.leaf, icon: LayoutGrid, test: () => true },
  pinned: { name: "Pinned", colour: glass.amber, icon: Pin, test: (n) => n.is_pinned },
  links: { name: "Links", colour: glass.plum, icon: Link2, test: (n) => Boolean(n.url) },
  reminder: { name: "With a reminder", colour: glass.tangerine, icon: AlarmClock, test: (n) => Boolean(n.marks?.dueAt) },
  private: { name: "Private", colour: "#56645e", icon: Lock, test: (n) => n.is_private },
};
export const kindColour: Record<Source, string> = { note: glass.cobalt, article: glass.plum, video: glass.cherry, post: glass.cobalt, code: "#3d4a45", picture: glass.tangerine, checklist: glass.leaf };
/** Every filter asks for every note, so each address is read once. */
const read = new WeakMap<LocalNote, string>();
function siteOf(n: LocalNote): string | undefined {
  if (!n.url) return undefined;
  const id = read.get(n) ?? readLink(n.url)?.site.id ?? "";
  read.set(n, id);
  return id || undefined;
}

export function filterOf(id: FilterId): Filter | null {
  if (Object.hasOwn(fixed, id)) return { id, ...fixed[id]! };
  const at = id.indexOf(":"), kind = id.slice(0, at), rest = id.slice(at + 1);
  if (at < 0 || !rest) return null;
  if (kind === "kind" && Object.hasOwn(sources, rest)) {
    const source = rest as Source;
    return { id, name: source === "article" ? "Articles" : sources[source].many, colour: kindColour[source], icon: sources[source].icon, test: (n) => sourceOf(n) === source };
  }
  if (kind === "site") {
    const site = siteById(rest);
    return { id, name: site.name, colour: site.colour, site, test: (n) => siteOf(n) === rest };
  }
  if (kind === "words") {
    const wanted = rest.toLowerCase().split(/\s+/);
    return { id, name: rest, colour: glass.cherry, icon: Quote, test: (n) => {
      const text = `${n.title} ${n.body_text} ${n.summary ?? ""} ${n.url ?? ""}`.toLowerCase();
      return wanted.every((w) => text.includes(w));
    } };
  }
  return null;
}

export const usualBar: FilterId[] = ["pinned", "kind:note", "links", "site:youtube", "site:x", "site:reddit", "site:github", "kind:picture", "kind:checklist"];
const extras: FilterId[] = ["reminder", "private", "kind:video", "kind:post", "kind:code", "kind:article"];

/** Sites the person really saves from, most used first. */
export function savedSites(notes: readonly LocalNote[]): FilterId[] {
  const counts = new Map<string, number>();
  for (const n of notes) {
    const id = siteOf(n);
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).map(([id]) => `site:${id}`);
}
/** The person's own bar, or the usual one with up to three more sites they save from. */
export function barOf(own: readonly FilterId[] | null | undefined, notes: readonly LocalNote[]): Filter[] {
  const ids = own ?? [...usualBar, ...savedSites(notes).filter((id) => !usualBar.includes(id)).slice(0, 3)];
  return ["all", ...ids].flatMap((id) => filterOf(id) ?? []);
}
/** What can still be added: states and kinds first, then their own sites, then the best known ones. */
export function choicesFor(chosen: readonly FilterId[], notes: readonly LocalNote[]): Filter[] {
  const ids = new Set([...usualBar, ...extras, ...savedSites(notes).slice(0, 20), ...knownSites.slice(0, 24).map((id) => `site:${id}`)]);
  return [...ids].filter((id) => !chosen.includes(id)).flatMap((id) => filterOf(id) ?? []);
}
/** What someone typed for a filter of their own: an address becomes a site, anything else becomes words. */
export function ownFilter(typed: string): FilterId | null {
  const text = typed.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!text) return null;
  const url = /^https?:\/\//i.test(text) ? text : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text) ? `https://${text}` : null;
  const site = url && readLink(url)?.site.id;
  return site ? `site:${site}` : `words:${text}`;
}
