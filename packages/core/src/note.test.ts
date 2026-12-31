import { describe, expect, it } from "vitest";
import { readCapture } from "./note";

describe("readCapture", () => {
  it("ignores blank text", () => expect(readCapture(" \n ")).toBeNull());
  it("reads a lone address as a link", () =>
    expect(readCapture(" https://example.com/a ")).toMatchObject({ kind: "link", url: "https://example.com/a" }));
  it("keeps an address inside a sentence as text", () =>
    expect(readCapture("see https://example.com")).toMatchObject({ kind: "text", url: null }));
  it("never reads javascript: as a link", () =>
    expect(readCapture("javascript:alert(1)")).toMatchObject({ kind: "text", url: null }));
  it("uses the first line as the title", () =>
    expect(readCapture("Bread\nflour\nwater")).toMatchObject({ title: "Bread", body_text: "flour\nwater" }));
  it("keeps a long first line whole, in the body", () => {
    const long = "word ".repeat(60).trim();
    expect(readCapture(long)).toMatchObject({ title: "", body_text: long });
  });
});
