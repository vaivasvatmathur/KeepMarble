import { describe, expect, it } from "vitest";
import { findPassages } from "./passages";

const notes = [
  { id: "bread", title: "Rye bread", text: "500 g flour and 350 g water. Bake for 45 minutes." },
  { id: "bike", title: "Bike shop", text: "They fixed the back brake. Pads were worn." },
  { id: "asha", title: "Asha's birthday", text: "14 March. She likes watercolours." },
  { id: "long", title: "Trip", text: `${"We walked and walked. ".repeat(40)}The ferry leaves at nine.` },
];
const ids = (q: string) => findPassages(notes, q).map((p) => p.noteId);

describe("findPassages", () => {
  it("finds a note by its words", () => expect(ids("How long do I bake the rye bread?")).toEqual(["bread"]));
  it("matches other forms of a word", () => expect(ids("brakes")).toEqual(["bike"]));
  it("reads a possessive", () => expect(ids("When is Asha's birthday?")).toEqual(["asha"]));
  it("returns the part that matches, not the whole note", () => {
    const [p] = findPassages(notes, "When does the ferry leave?");
    expect(p?.text).toContain("ferry");
    expect(p!.text.length).toBeLessThan(400);
  });
  it("says nothing when the notes do not cover it", () => {
    expect(ids("What is the capital of Peru?")).toEqual([]);
    expect(ids("what is it")).toEqual([]);
  });
});
