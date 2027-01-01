import { expect, it } from "vitest";
import type { LocalNote } from "@/local/db";
import { barOf, choicesFor, filterOf, ownFilter, savedSites, usualBar } from "./filters";
import { readLink } from "./links";

const said = (url: string) => {
  const l = readLink(url);
  return l && [l.site.name, l.what, l.detail];
};
it("says what a link is from its address alone", () => {
  expect(said("https://www.youtube.com/watch?v=abc")).toEqual(["YouTube", "Video", ""]);
  expect(said("https://youtu.be/abc")).toEqual(["YouTube", "Video", ""]);
  expect(said("https://youtube.com/shorts/abc")).toEqual(["YouTube", "Short", ""]);
  expect(said("https://x.com/ada/status/1")).toEqual(["X", "Post", "@ada"]);
  expect(said("https://old.reddit.com/r/bread/comments/1/rye")).toEqual(["Reddit", "Post", "r/bread"]);
  expect(said("https://github.com/ada/engine/pull/12")).toEqual(["GitHub", "Pull request 12", "ada/engine"]);
  expect(said("https://docs.google.com/spreadsheets/d/1")).toEqual(["Google Sheets", "Spreadsheet", ""]);
  expect(said("https://www.google.co.in/maps/place/Pune")).toEqual(["Google Maps", "Place", ""]);
  expect(said("https://en.wikipedia.org/wiki/Glass_marble")).toEqual(["Wikipedia", "Article", "Glass marble"]);
  expect(said("https://open.spotify.com/intl-de/track/1")).toEqual(["Spotify", "Song", ""]);
  expect(said("https://example.com/a.pdf")).toEqual(["example.com", "PDF", ""]);
});
it("is not fooled by look-alikes, odd addresses or broken ones", () => {
  expect(said("https://notgithub.com/a/b")).toEqual(["notgithub.com", "Link", ""]);
  expect(said("https://github.com.evil.test/a/b")).toEqual(["github.com.evil.test", "Link", ""]);
  expect(said("https://constructor/a")).toEqual(["constructor", "Link", ""]);
  expect(said("https://en.wikipedia.org/wiki/%E0%A4%A")).toEqual(["Wikipedia", "Article", "%E0%A4%A"]);
  expect([said("javascript:alert(1)"), said("https://"), said("hello")]).toEqual([null, null, null]);
});

const n = (o: Partial<LocalNote>) => ({ id: "1", kind: "text", title: "", body_text: "", url: null, summary: null, is_pinned: false, is_private: false, ...o }) as LocalNote;
const link = (url: string) => n({ kind: "link", url });
it("sorts notes into filters", () => {
  const finds = (id: string, note: LocalNote) => filterOf(id)!.test(note);
  expect(finds("site:github", link("https://github.com/a/b"))).toBe(true);
  expect(finds("site:github", link("https://gitlab.com/a/b"))).toBe(false);
  expect(finds("links", n({}))).toBe(false);
  expect(finds("words:rye bread", n({ title: "Bread", body_text: "With RYE flour" }))).toBe(true);
  expect(finds("words:rye bread", n({ title: "Bread" }))).toBe(false);
  expect([filterOf("kind:nothing"), filterOf("words:"), filterOf("toString"), filterOf("")]).toEqual([null, null, null, null]);
});
it("builds the bar, with the sites someone uses, until they choose their own", () => {
  const notes = [link("https://example.com/1"), link("https://example.com/2"), link("https://medium.com/x"), link("https://github.com/a/b")];
  expect(savedSites(notes)).toEqual(["site:example.com", "site:github", "site:medium"]);
  expect(barOf(undefined, notes).map((f) => f.id)).toEqual(["all", ...usualBar, "site:example.com", "site:medium"]);
  expect(barOf(["words:tax", "gone"], notes).map((f) => f.name)).toEqual(["Everything", "tax"]);
  expect(barOf([], notes)).toHaveLength(1);
  expect(choicesFor(usualBar, notes).map((f) => f.id)).not.toContain("pinned");
});
it("turns what someone types into a filter", () => {
  expect([ownFilter("https://github.com/a"), ownFilter("nytimes.com"), ownFilter("my.site.org/blog"), ownFilter("  tax   return "), ownFilter(" ")])
    .toEqual(["site:github", "site:nytimes", "site:my.site.org", "words:tax return", null]);
});
