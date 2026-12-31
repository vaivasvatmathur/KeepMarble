import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  applyEdit,
  conflicts,
  emptyState,
  mergeStates,
  nextEditTime,
  purge,
  winner,
  type Edit,
} from "./sync";

/** A random history: each edit is based on an earlier edit or on nothing. */
const history = fc
  .array(fc.record({ parent: fc.nat(), clock: fc.integer({ min: 0, max: 50 }), root: fc.boolean() }), {
    minLength: 1,
    maxLength: 12,
  })
  .map((steps) => {
    const edits: Edit<string>[] = [];
    steps.forEach((step, i) => {
      const base = i === 0 || step.root ? undefined : edits[step.parent % i];
      edits.push({
        editId: `e${i}`,
        baseEditId: base?.editId ?? null,
        editedAt: nextEditTime(step.clock, base?.editedAt ?? null),
        content: `text ${i}`,
      });
    });
    return edits;
  });

const shuffled = history.chain((edits) =>
  fc.tuple(
    fc.constant(edits),
    fc.shuffledSubarray(edits, { minLength: edits.length }),
    fc.array(fc.constantFrom(...edits)),
  ),
);
const replay = (edits: Edit<string>[]) => edits.reduce(applyEdit<string>, emptyState<string>());

describe("sync merge", () => {
  it("gives the same result in any order, with any repeats", () => {
    fc.assert(
      fc.property(shuffled, ([edits, reordered, repeats]) => {
        expect(replay([...reordered, ...repeats])).toEqual(replay(edits));
      }),
    );
  });

  it("merges two devices the same way from either side", () => {
    fc.assert(
      fc.property(history, fc.nat(), (edits, cut) => {
        const at = cut % edits.length;
        const a = replay(edits.slice(0, at));
        const b = replay(edits.slice(at));
        expect(mergeStates(a, b)).toEqual(mergeStates(b, a));
        expect(mergeStates(a, b)).toEqual(replay(edits));
      }),
    );
  });

  it("never loses text: every edit is a head or was built on", () => {
    fc.assert(
      fc.property(history, (edits) => {
        const state = replay(edits);
        const heads = new Set(state.heads.map((e) => e.editId));
        for (const e of edits) expect(heads.has(e.editId) || state.superseded.has(e.editId)).toBe(true);
      }),
    );
  });

  const base: Edit<string> = { editId: "a", baseEditId: null, editedAt: 10, content: "base" };

  it("keeps the later edit and reports the other as a conflict", () => {
    const phone: Edit<string> = { editId: "b", baseEditId: "a", editedAt: 20, content: "phone" };
    const laptop: Edit<string> = { editId: "c", baseEditId: "a", editedAt: 30, content: "laptop" };
    const state = replay([base, laptop, phone]);
    expect(winner(state)?.content).toBe("laptop");
    expect(conflicts(state).map((e) => e.content)).toEqual(["phone"]);
  });

  it("reports no conflict for ordinary successive edits", () => {
    const next: Edit<string> = { editId: "b", baseEditId: "a", editedAt: 20, content: "next" };
    expect(conflicts(replay([base, next]))).toEqual([]);
  });

  it("does not bring back a permanently deleted note", () => {
    const late: Edit<string> = { editId: "z", baseEditId: "a", editedAt: 999, content: "late" };
    const state = applyEdit(purge(replay([base])), late);
    expect(state.purged).toBe(true);
    expect(state.heads).toEqual([]);
  });
});
