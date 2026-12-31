import type { PullResult, PushResult, ServerNote } from "@keepmarble/core";
import type { LocalDb, LocalNote, OutboxEntry, TimeCall } from "./db";

/** The server said no, and asking again will not help. */
export class RefusedError extends Error {}

export interface Transport {
  push(entry: OutboxEntry): Promise<PushResult>;
  purge(noteId: string): Promise<void>;
  pull(after: number): Promise<PullResult>;
  /** Sends one change to a reminder or deletion rule. */
  call(call: TimeCall): Promise<void>;
}

const toLocal = (n: ServerNote): LocalNote => ({
  id: n.id,
  kind: n.kind,
  title: n.title,
  body_json: n.body_json,
  body_text: n.body_text,
  url: n.url,
  is_pinned: n.is_pinned,
  is_private: n.is_private,
  created_at: n.created_at,
  deleted_at: n.deleted_at,
  edit_id: n.edit_id,
  updated_at: n.updated_at,
  site_name: n.site_name,
  summary: n.summary,
});

async function settle(db: LocalDb, entry: OutboxEntry, result: PushResult): Promise<void> {
  await db.transaction("rw", db.notes, db.outbox, db.notices, db.files, async () => {
    await db.outbox.delete(entry.seq);
    const title = entry.content?.is_private ? "" : (entry.content?.title ?? "");
    if (result.status === "purged") {
      // A purge queued here meanwhile is fine to leave: it does nothing twice.
      await db.outbox.where("noteId").equals(entry.noteId).and((e) => e.action === "edit").delete();
      await db.notes.delete(entry.noteId);
      await db.files.where("noteId").equals(entry.noteId).delete();
      await db.notices.add({ noteId: entry.noteId, kind: "deleted_elsewhere", title });
      return;
    }
    if (result.status === "conflict_won" || result.status === "conflict_lost") {
      await db.notices.add({ noteId: entry.noteId, kind: "conflict", title });
    }
    const waiting = await db.outbox.where("noteId").equals(entry.noteId).count();
    if (waiting === 0 && result.note) await db.notes.put(toLocal(result.note));
  });
}

async function pushAll(db: LocalDb, transport: Transport): Promise<void> {
  const stuck = new Set<string>();
  let after = 0;
  for (;;) {
    // Marking it sent in the same transaction as reading it stops a late local merge.
    const entry = await db.transaction("rw", db.outbox, async () => {
      const next = await db.outbox
        .where("seq")
        .above(after)
        .filter((e) => {
          if (e.refused) stuck.add(e.noteId);
          return !stuck.has(e.noteId);
        })
        .first();
      if (next) await db.outbox.update(next.seq, { sent: 1 });
      return next;
    });
    if (!entry) return;
    after = entry.seq;
    try {
      if (entry.action === "purge") {
        await transport.purge(entry.noteId);
        await db.outbox.delete(entry.seq);
      } else {
        await settle(db, entry, await transport.push(entry));
      }
    } catch (error) {
      if (!(error instanceof RefusedError)) throw error;
      stuck.add(entry.noteId);
      await db.transaction("rw", db.outbox, db.notices, async () => {
        await db.outbox.update(entry.seq, { refused: error.message });
        await db.notices.add({
          noteId: entry.noteId,
          kind: "refused",
          title: entry.content?.is_private ? "" : (entry.content?.title ?? ""),
        });
      });
    }
  }
}

/** In order, and after the notes, so the server knows the note a reminder is for. */
async function callAll(db: LocalDb, transport: Transport): Promise<void> {
  for (;;) {
    const next = await db.calls.orderBy("seq").first();
    if (!next) return;
    try {
      await transport.call(next);
    } catch (error) {
      if (!(error instanceof RefusedError)) throw error;
      // Opening a note that is gone is no news to anyone.
      if (next.name !== "open_note") {
        const note = await db.notes.get(next.noteId);
        await db.notices.add({ noteId: next.noteId, kind: "time_refused", title: note?.is_private ? "" : (note?.title ?? "") });
      }
    }
    await db.calls.delete(next.seq);
  }
}

async function pullAll(db: LocalDb, transport: Transport): Promise<void> {
  for (;;) {
    const after = (await db.meta.get("revision"))?.value ?? 0;
    const page = await transport.pull(after);
    await db.transaction("rw", db.notes, db.outbox, db.meta, db.files, async () => {
      for (const note of page.notes) {
        // A note with unsent edits is settled by its own push, which returns the result.
        if ((await db.outbox.where("noteId").equals(note.id).count()) === 0) await db.notes.put(toLocal(note));
      }
      await db.notes.bulkDelete(page.purged);
      await db.files.where("noteId").anyOf(page.purged).delete();
      await db.outbox.where("noteId").anyOf(page.purged).delete();
      await db.meta.put({ key: "revision", value: page.revision });
    });
    if (page.revision === after) return;
  }
}

/** Sends local changes in order, then fetches the rest. Throws if the network fails. */
export async function syncOnce(db: LocalDb, transport: Transport): Promise<void> {
  await pushAll(db, transport);
  await callAll(db, transport);
  await pullAll(db, transport);
}
