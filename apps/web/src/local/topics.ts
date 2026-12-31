import { glass, type GlassColour } from "@keepmarble/ui";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LocalDb, LocalNote } from "./db";
import { dueAt } from "./time";

/** Asks our own project to embed what is waiting, then copies the topics here. */
export async function organise(db: LocalDb, supabase: SupabaseClient): Promise<void> {
  // Two texts a call. The rest continues at the next sync.
  for (let i = 0; i < 25; i++) {
    const { data, error } = await supabase.functions.invoke("embed", { body: {} });
    if (error) {
      // Words still work without it, so topics are copied all the same.
      console.warn("Embedding is not available", (error as Error).name);
      break;
    }
    if (!data?.done) break;
  }
  await copyTopics(db, supabase);
}

export async function copyTopics(db: LocalDb, supabase: SupabaseClient): Promise<void> {
  const [topics, links] = await Promise.all([
    supabase.from("topics").select("id, name, colour").order("created_at"),
    supabase.from("note_topics").select("note_id, topic_id"),
  ]);
  if (topics.error || links.error) throw new Error("Topics could not be read");
  await db.transaction("rw", db.topics, db.noteTopics, async () => {
    await Promise.all([db.topics.clear(), db.noteTopics.clear()]);
    await db.topics.bulkAdd(topics.data);
    await db.noteTopics.bulkAdd(links.data.map((l) => ({ noteId: l.note_id, topicId: l.topic_id })));
  });
}

/** Notes with everything that their marbles show: topic, reminder and deletion date. */
export async function notesWithTopics(db: LocalDb): Promise<LocalNote[]> {
  const [notes, topics, links, reminders, expiries] = await Promise.all([db.notes.toArray(), db.topics.toArray(), db.noteTopics.toArray(), db.reminders.toArray(), db.expiries.toArray()]);
  const due = new Map(reminders.map((r) => [r.noteId, dueAt(r)])), gone = new Map(expiries.map((e) => [e.noteId, e.delete_at]));
  const byId = new Map(topics.map((t) => [t.id, t])), byNote = new Map(links.map((l) => [l.noteId, byId.get(l.topicId)]));
  return notes.map((n) => {
    const topic = byNote.get(n.id), dueTime = due.get(n.id), deleteAt = gone.get(n.id);
    if (!topic && !dueTime && !deleteAt) return n;
    return { ...n, marks: { ...n.marks, ...(topic ? { topic: { name: topic.name, colour: topic.colour } } : {}), ...(dueTime ? { dueAt: dueTime } : {}), ...(deleteAt ? { deleteAt } : {}) } };
  });
}

/** The colour used least so far. */
export function nextColour(used: readonly GlassColour[]): GlassColour {
  const count = (c: GlassColour) => used.filter((u) => u === c).length;
  return (Object.keys(glass) as GlassColour[]).reduce((best, c) => (count(c) < count(best) ? c : best));
}
