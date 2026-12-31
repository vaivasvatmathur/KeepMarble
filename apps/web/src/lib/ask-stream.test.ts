import { afterEach, expect, it, vi } from "vitest";
import { nextColour } from "../local/topics";
import { readPart } from "./ask-stream";

afterEach(() => vi.unstubAllGlobals());
const reply = (pieces: string[]) => vi.stubGlobal("fetch", async () => new Response(new ReadableStream({
  start(c) { for (const p of pieces) c.enqueue(new TextEncoder().encode(p)); c.close(); },
})));

it("joins lines that arrive cut in the middle", async () => {
  const all = '{"type":"sources","sources":[{"number":1}]}\n{"type":"text","text":"Hé"}\n{"type":"text","text":"llo [1]"}\n{"type":"end","outcome":"answered","cited":[1],"followUps":[]}\n';
  reply(all.match(/[\s\S]{1,7}/g)!);
  expect(await readPart("/x", {}, () => {})).toMatchObject({ text: "Héllo [1]", outcome: "answered", cited: [1], sources: [{ number: 1 }] });
});
it("calls a reply without an end a failure, and keeps its words", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  reply(['{"type":"text","text":"Half"}\n']);
  expect(await readPart("/x", {}, () => {})).toMatchObject({ text: "Half", outcome: "failed" });
});
it("gives a new topic the colour used least", () => {
  expect(nextColour([])).toBe("cobalt");
  expect(nextColour(["cobalt", "tangerine", "cobalt"])).toBe("cherry");
});
