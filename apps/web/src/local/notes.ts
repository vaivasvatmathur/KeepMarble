import { nextEditTime, readCapture, type NoteContent } from "@keepmarble/core";
import type { LocalDb, LocalNote } from "./db";

const contentOf = (n: LocalNote): NoteContent => ({
  kind: n.kind,
  title: n.title,
  body_json: n.body_json,
  body_text: n.body_text,
  url: n.url,
  is_pinned: n.is_pinned,
  is_private: n.is_private,
  created_at: n.created_at,
  deleted_at: n.deleted_at,
});

async function record(db: LocalDb, note: LocalNote, base: string | null): Promise<void> {
  const change = { editId: note.edit_id, editedAt: note.updated_at, content: contentOf(note) };
  const last = await db.outbox.where("noteId").equals(note.id).last();
  // Joins changes that were never sent. A sent one may already be on the server.
  if (last && last.sent === 0 && last.action === "edit" && !last.refused) {
    await db.outbox.update(last.seq, change);
  } else {
    await db.outbox.add({ noteId: note.id, action: "edit", baseEditId: base, sent: 0, refused: null, ...change });
  }
}

export async function capture(
  db: LocalDb,
  text: string,
  options: { isPrivate?: boolean; now?: number; image?: Blob } = {},
): Promise<LocalNote | null> {
  const { image } = options;
  const words = readCapture(text) ?? { title: "", body_text: "", url: null };
  const parsed = image ? { ...words, kind: "image" as const } : readCapture(text);
  if (!parsed) return null;
  const time = new Date(options.now ?? Date.now()).toISOString();
  const note: LocalNote = {
    ...parsed,
    id: crypto.randomUUID(),
    edit_id: crypto.randomUUID(),
    body_json: null,
    is_pinned: false,
    is_private: options.isPrivate ?? false,
    created_at: time,
    updated_at: time,
    deleted_at: null,
    site_name: null,
    summary: null,
  };
  await db.transaction("rw", db.notes, db.outbox, db.files, async () => {
    if (image) await db.files.add({ id: crypto.randomUUID(), noteId: note.id, blob: image, uploaded: 0, refused: 0 });
    await db.notes.add(note);
    await record(db, note, null);
  });
  return note;
}

export type NotePatch = Partial<Omit<NoteContent, "created_at">>;

export async function editNote(db: LocalDb, id: string, patch: NotePatch, now = Date.now()): Promise<void> {
  await db.transaction("rw", db.notes, db.outbox, async () => {
    const old = await db.notes.get(id);
    if (!old) return;
    const time = nextEditTime(now, Date.parse(old.updated_at));
    const note = { ...old, ...patch, edit_id: crypto.randomUUID(), updated_at: new Date(time).toISOString() };
    await db.notes.put(note);
    await record(db, note, old.edit_id);
  });
}

export const moveToBin = (db: LocalDb, id: string, now = Date.now()) =>
  editNote(db, id, { deleted_at: new Date(now).toISOString() }, now);
export const restore = (db: LocalDb, id: string) => editNote(db, id, { deleted_at: null });

export async function deleteForGood(db: LocalDb, id: string): Promise<void> {
  await db.transaction("rw", [db.notes, db.outbox, db.files, db.reminders, db.expiries, db.calls], async () => {
    await Promise.all([db.reminders.delete(id), db.expiries.delete(id), db.calls.where("noteId").equals(id).delete()]);
    await db.files.where("noteId").equals(id).delete();
    // Waiting edits hold the note's words, so they go too.
    await db.outbox.where("noteId").equals(id).delete();
    await db.notes.delete(id);
    await db.outbox.add({
      noteId: id,
      action: "purge",
      editId: crypto.randomUUID(),
      baseEditId: null,
      editedAt: new Date().toISOString(),
      content: null,
      sent: 0,
      refused: null,
    });
  });
}

/** Every word must appear somewhere in the note. Titles rank first, then newer notes. */
export function searchLocal(notes: readonly LocalNote[], query: string): LocalNote[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...notes];
  const inAll = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  return notes
    .filter((n) => inAll([n.title, n.body_text, n.url, n.site_name, n.summary].filter(Boolean).join(" ")))
    .sort((a, b) => Number(inAll(b.title)) - Number(inAll(a.title)) || b.updated_at.localeCompare(a.updated_at));
}
