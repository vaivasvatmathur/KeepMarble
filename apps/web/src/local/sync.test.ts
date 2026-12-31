import "fake-indexeddb/auto";
import { applyEdit, conflicts, emptyState, winner, type NoteContent, type NoteState, type ServerNote } from "@keepmarble/core";
import { beforeEach, describe, expect, it } from "vitest";
import { LocalDb, type OutboxEntry, type TimeCall } from "./db";
import { capture, deleteForGood, editNote, moveToBin, searchLocal } from "./notes";
import { RefusedError, syncOnce, type Transport } from "./sync";

/** A small server that follows the same rule as push_note. */
class FakeServer implements Transport {
  revision = 0;
  states = new Map<string, NoteState<NoteContent>>();
  revisions = new Map<string, number>();
  gone = new Map<string, number>();
  seen = new Set<string>();
  offline = false;
  loseReply = 0;
  refuse = false;

  private view(id: string): ServerNote {
    const top = winner(this.states.get(id)!)!;
    return { ...top.content, id, edit_id: top.editId, updated_at: new Date(top.editedAt).toISOString(), site_name: null, summary: null };
  }
  private check() {
    if (this.offline) throw new TypeError("Failed to fetch");
  }
  async push(e: OutboxEntry) {
    this.check();
    if (this.refuse) throw new RefusedError("limit");
    if (this.gone.has(e.noteId)) return { status: "purged" as const };
    if (this.seen.has(e.editId)) return { status: "repeated" as const, note: this.view(e.noteId) };
    this.seen.add(e.editId);
    const before = this.states.get(e.noteId) ?? emptyState<NoteContent>();
    const after = applyEdit(before, { editId: e.editId, baseEditId: e.baseEditId, editedAt: Date.parse(e.editedAt), content: e.content! });
    this.states.set(e.noteId, after);
    this.revisions.set(e.noteId, ++this.revision);
    if (this.loseReply-- > 0) throw new TypeError("connection reset");
    const status = conflicts(after).length <= conflicts(before).length ? "applied" : winner(after)!.editId === e.editId ? "conflict_won" : "conflict_lost";
    return { status, note: this.view(e.noteId) } as const;
  }
  async purge(id: string) {
    this.check();
    this.states.delete(id);
    this.revisions.delete(id);
    this.gone.set(id, ++this.revision);
  }
  calls: string[] = [];
  async call(c: TimeCall) {
    this.check();
    if (!this.states.has(c.noteId)) throw new RefusedError("Unknown note");
    this.calls.push(c.name);
  }
  async pull(after: number) {
    this.check();
    const notes = [...this.revisions].filter(([, r]) => r > after).map(([id]) => this.view(id));
    const purged = [...this.gone].filter(([, r]) => r > after).map(([id]) => id);
    return { notes, purged, revision: this.revision };
  }
}

let server: FakeServer, laptop: LocalDb, phone: LocalDb;
beforeEach(() => {
  server = new FakeServer();
  laptop = new LocalDb(crypto.randomUUID());
  phone = new LocalDb(crypto.randomUUID());
});
const save = async (db: LocalDb, text: string) => (await capture(db, text))!;

describe("offline sync", () => {
  it("brings a note saved offline to a second browser after reconnecting", async () => {
    server.offline = true;
    const note = await save(laptop, "Bread\nflour");
    await expect(syncOnce(laptop, server)).rejects.toThrow("Failed to fetch");
    expect(await laptop.notes.count()).toBe(1);
    server.offline = false;
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect(await phone.notes.get(note.id)).toMatchObject({ title: "Bread", body_text: "flour" });
    expect(await laptop.outbox.count()).toBe(0);
  });

  it("sends many offline edits as one", async () => {
    const note = await save(laptop, "a");
    for (const title of ["ab", "abc", "abcd"]) await editNote(laptop, note.id, { title });
    expect(await laptop.outbox.count()).toBe(1);
    await syncOnce(laptop, server);
    expect(server.seen.size).toBe(1);
    expect((await laptop.notes.get(note.id))?.title).toBe("abcd");
  });

  it("makes no false conflict when a reply is lost and typing continues", async () => {
    const note = await save(laptop, "a");
    server.loseReply = 1;
    await expect(syncOnce(laptop, server)).rejects.toThrow("connection reset");
    await editNote(laptop, note.id, { title: "ab" });
    await syncOnce(laptop, server);
    expect(await laptop.notices.count()).toBe(0);
    expect(winner(server.states.get(note.id)!)!.content.title).toBe("ab");
  });

  it("agrees on both devices after a conflict, and tells the person", async () => {
    const note = await save(laptop, "base");
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    const later = Date.now() + 1000;
    await editNote(phone, note.id, { title: "from phone" }, later);
    await editNote(laptop, note.id, { title: "from laptop" }, later + 1000);
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    expect((await phone.notes.get(note.id))?.title).toBe("from laptop");
    expect((await laptop.notes.get(note.id))?.title).toBe("from laptop");
    expect((await phone.notices.toArray()).map((n) => n.kind)).toEqual(["conflict"]);
    expect(conflicts(server.states.get(note.id)!)[0]?.content.title).toBe("from phone");
  });

  it("does not overwrite edits made while a pull is on its way", async () => {
    const note = await save(laptop, "base");
    await syncOnce(laptop, server);
    await editNote(phone, note.id, {});
    await syncOnce(phone, server);
    const pull = server.pull.bind(server);
    server.pull = async (after) => {
      const page = await pull(after);
      server.pull = pull;
      await editNote(phone, note.id, { title: "typed during pull" });
      return page;
    };
    await phone.meta.put({ key: "revision", value: 0 });
    await syncOnce(phone, server);
    expect((await phone.notes.get(note.id))?.title).toBe("typed during pull");
  });

  it("deletes for good everywhere, and a late edit does not bring it back", async () => {
    const note = await save(laptop, "secret plan");
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    await editNote(phone, note.id, { title: "late edit" });
    await deleteForGood(laptop, note.id);
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect(await phone.notes.count()).toBe(0);
    expect(server.states.size).toBe(0);
    expect(JSON.stringify(await laptop.outbox.toArray())).not.toContain("secret");
  });

  it("keeps a refused note on the device and carries on with others", async () => {
    server.refuse = true;
    const note = await save(laptop, "one too many");
    await syncOnce(laptop, server);
    server.refuse = false;
    await save(laptop, "fine");
    await syncOnce(laptop, server);
    expect(server.states.size).toBe(1);
    expect(await laptop.notes.get(note.id)).toBeDefined();
    expect((await laptop.notices.toArray()).map((n) => n.kind)).toEqual(["refused"]);
  });

  it("moves to the bin on every device", async () => {
    const note = await save(laptop, "old");
    await moveToBin(laptop, note.id);
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect((await phone.notes.get(note.id))?.deleted_at).not.toBeNull();
  });
});

describe("searchLocal", () => {
  it("needs every word and puts title matches first", async () => {
    await save(laptop, "Shopping\nrye bread and milk");
    await save(laptop, "Rye bread\nrecipe");
    await save(laptop, "Bread knife");
    const notes = await laptop.notes.toArray();
    expect(searchLocal(notes, "bread RYE").map((n) => n.title)).toEqual(["Rye bread", "Shopping"]);
  });
});
