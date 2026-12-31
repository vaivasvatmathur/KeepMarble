import { findPassages } from "@keepmarble/core";

export interface Found {
  noteId: string;
  title: string;
  text: string;
  /** Cosine distance to the question. null without embeddings. */
  distance: number | null;
}

/** Measured with `pnpm eval`; see docs/decisions/0008. */
export const CLOSE = 0.17;
export const NEAR = 0.2;

/**
 * Drops what does not fit the question, so an off-topic question never reaches a model.
 * A passage stays if its meaning is close, or its words match and its meaning is not far.
 */
export function relevant<T extends Found>(found: readonly T[], question: string): T[] {
  const matching = new Set(findPassages(found.map((f, i) => ({ id: String(i), title: f.title, text: f.text })), question, found.length).map((p) => p.noteId));
  return found.filter((f, i) => (f.distance === null ? matching.has(String(i)) : f.distance < CLOSE || (matching.has(String(i)) && f.distance < NEAR)));
}
