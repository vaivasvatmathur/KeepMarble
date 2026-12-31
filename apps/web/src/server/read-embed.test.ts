import { expect, it } from "vitest";
import { embedAddress, readEmbed } from "./read-embed";

it("asks a service only about its own pages", () => {
  expect(embedAddress("https://youtu.be/abc?t=1&x=2")).toBe("https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fyoutu.be%2Fabc%3Ft%3D1%26x%3D2");
  expect(embedAddress("https://x.com/")).toBeNull();
  expect(embedAddress("https://youtube.com.evil.test/watch")).toBeNull();
});
it("reads a video", () => {
  expect(readEmbed('{"title":"Bridges","author_name":"Ada","html":"<iframe></iframe>"}', "https://youtu.be/a")).toMatchObject({ title: "Bridges", summary: "By Ada", siteName: "YouTube" });
});
it("reads the words of a post and none of its HTML", () => {
  const d = readEmbed(JSON.stringify({ author_name: "Ada", html: '<blockquote><p>Read <b>more</b><script>alert(1)</script></p></blockquote><script src="//evil"></script>' }), "https://x.com/a/status/1");
  expect(d).toMatchObject({ siteName: "X", summary: expect.stringMatching(/^Read more/) });
  expect(JSON.stringify(d)).not.toContain("<");
});
it("survives a broken reply", () => expect(readEmbed("oops", "https://vimeo.com/1")).toMatchObject({ title: null, siteName: "Vimeo" }));
