import { findPassages } from "@keepmarble/core";
import { expect, it } from "vitest";
import { preparedAnswers, sampleNotes } from "./sample";

const notes = sampleNotes(Date.now());
it("cites only sample notes that exist and are not private", () => {
  for (const { answer, sources } of preparedAnswers) {
    for (const id of sources) expect(notes.find((n) => n.id === id)?.is_private).toBe(false);
    const cited = [...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
    expect(new Set(cited)).toEqual(new Set(sources.map((_, i) => i + 1)));
  }
});
it("takes every number in an answer from its sources", () => {
  for (const { answer, sources } of preparedAnswers) {
    const text = sources.map((id) => notes.find((n) => n.id === id)!.body_text).join(" ");
    for (const n of answer.replace(/\[\d+\]/g, "").match(/\d+/g) ?? []) expect(text).toContain(n);
  }
});
it("finds the main source for each sample question by words alone", () => {
  for (const { question, sources } of preparedAnswers) {
    const found = findPassages(notes.map((n) => ({ id: n.id, title: n.title, text: n.body_text })), question);
    expect(found.map((p) => p.noteId)).toContain(sources[0]);
  }
});
