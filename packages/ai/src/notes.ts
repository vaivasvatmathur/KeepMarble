import { fitSources } from "./prompt";
import { relevant, type Found } from "./relevant";

/** The parts of a Supabase client used here. It must carry the person's own session. */
export interface NotesDb {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
  functions: { invoke(name: string, options: { body: Record<string, unknown> }): Promise<{ data: unknown; error: unknown }> };
}
interface Row { note_id: string; title: string; passage: string; distance: number | null }
export type NoteSource = Found & { number: number };

/** Embeddings are optional: without them, Ask matches words. */
async function embedQuestion(db: NotesDb, question: string): Promise<string | null> {
  const { data, error } = await db.functions.invoke("embed", { body: { query: question } });
  const embedding = (data as { embedding?: unknown } | null)?.embedding;
  if (error || !Array.isArray(embedding)) {
    console.warn("The question was not embedded; matching words only");
    return null;
  }
  return JSON.stringify(embedding);
}

/** Every candidate, before the relevance check. For the evals. */
export async function findForAI(db: NotesDb, question: string): Promise<Found[]> {
  const { data, error } = await db.rpc("passages_for_ai", { p_query: question, p_embedding: await embedQuestion(db, question), p_limit: 12 });
  if (error) throw new Error(`Notes could not be searched: ${error.message}`);
  return (data as Row[]).map((r) => ({ noteId: r.note_id, title: r.title, text: r.passage, distance: r.distance }));
}

/**
 * The only function that may hand note text to a model. The database function behind it
 * reads private.shareable_notes, so private and binned notes cannot appear.
 */
export async function getNotesForAI(db: NotesDb, question: string): Promise<NoteSource[]> {
  return fitSources(relevant(await findForAI(db, question), question).slice(0, 8));
}
