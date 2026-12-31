import { findForAI } from "@keepmarble/ai";
import { findPassages } from "@keepmarble/core";
import { it } from "vitest";
import { notes } from "./notes";
import { tuning } from "./questions";
import { prepare } from "./setup";

/** Prints distances for the tuning questions only. Run with TUNE=1. */
it.runIf(process.env.TUNE)("distances", async () => {
  const db = await prepare();
  console.log("notes", notes.length);
  const lines: string[] = [];
  for (const { ask, want, kind } of tuning) {
    const found = await findForAI(db, ask);
    const match = new Map(findPassages(found.map((f) => ({ id: f.noteId, title: f.title, text: f.text })), ask, 12).map((p) => [p.noteId, p.score]));
    const show = (i: number) => { const f = found[i]; return f ? `${notes.find((n) => n.id === f.noteId)!.key}:${f.distance?.toFixed(3)}/${(match.get(f.noteId) ?? 0).toFixed(2)}` : "-"; };
    const at = found.findIndex((f) => want.includes(notes.find((n) => n.id === f.noteId)!.key));
    lines.push(`${kind.padEnd(7)}${ask.slice(0, 44).padEnd(45)}rank ${String(at + 1 || "-").padEnd(3)}${at >= 0 ? show(at) : ""} | top ${[0, 1, 2].map(show).join("  ")}`);
  }
  console.log(lines.join("\n"));
});
