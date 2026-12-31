import { describe, expect, it } from "vitest";
import { readPage } from "./read-page";

const url = "https://www.example.com/bread?utm=1";
describe("readPage", () => {
  it("reads details as plain text", () => {
    const html = `<html><head><title>x</title><meta property="og:title" content="Rye &amp; wheat">
      <meta name="description" content=" Slow   bread "><link rel="canonical" href="/bread"></head><body></body></html>`;
    expect(readPage(html, url)).toEqual({
      title: "Rye & wheat", siteName: "example.com", summary: "Slow bread", canonicalUrl: "https://www.example.com/bread",
    });
  });
  it("ignores a canonical address on another site", () =>
    expect(readPage(`<head><link rel="canonical" href="https://evil.test/"></head>`, url).canonicalUrl).toBe(url));
  it("does not run scripts", () => {
    readPage(`<head><script>globalThis.ran = true</script></head>`, url);
    expect("ran" in globalThis).toBe(false);
  });
  it("copes with an empty page", () => expect(readPage("", url).title).toBeNull());
});
