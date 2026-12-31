import type { NoteContent } from "@keepmarble/core";
import type { GlassColour } from "@keepmarble/ui";
import Dexie, { type EntityTable } from "dexie";

/** What a marble can show beyond the note itself. Only the demo stores these; real topics live in their own tables. */
export interface Marks {
  topic?: { name: string; colour: GlassColour };
  dueAt?: string;
  deleteAt?: string;
}

export interface LocalNote extends NoteContent {
  id: string;
  /** The newest edit on this device, sent or not. */
  edit_id: string;
  updated_at: string;
  site_name: string | null;
  summary: string | null;
  marks?: Marks;
}

export interface OutboxEntry {
  seq: number;
  noteId: string;
  action: "edit" | "purge";
  editId: string;
  baseEditId: string | null;
  editedAt: string;
  content: NoteContent | null;
  /** 1 once sent, even if no reply came. Such an entry must not change. */
  sent: 0 | 1;
  /** Set when the server refused it. It waits for the person, not for the network. */
  refused: string | null;
}

export interface Notice {
  seq: number;
  noteId: string;
  kind: "conflict" | "deleted_elsewhere" | "refused" | "file_refused";
  title: string;
}

export interface LocalFile {
  id: string;
  noteId: string;
  blob: Blob;
  uploaded: 0 | 1;
  refused: 0 | 1;
}

/** Copies of the server's topics. Changed there first, then copied here. */
export interface LocalTopic { id: string; name: string; colour: GlassColour }
export interface LocalNoteTopic { noteId: string; topicId: string }

/** The person, as far as this device knows. */
export interface Me { key: "me"; name: string; welcomed: boolean }

export class LocalDb extends Dexie {
  notes!: EntityTable<LocalNote, "id">;
  outbox!: EntityTable<OutboxEntry, "seq">;
  notices!: EntityTable<Notice, "seq">;
  files!: EntityTable<LocalFile, "id">;
  topics!: EntityTable<LocalTopic, "id">;
  noteTopics!: EntityTable<LocalNoteTopic, "noteId">;
  me!: EntityTable<Me, "key">;
  meta!: EntityTable<{ key: string; value: number }, "key">;

  /** One database per person, so two accounts in one browser never mix. */
  constructor(ownerId: string) {
    super(`keepmarble-${ownerId}`);
    this.version(1).stores({
      notes: "id, updated_at",
      outbox: "++seq, noteId",
      notices: "++seq",
      meta: "key",
    });
    this.version(2).stores({ files: "id, noteId" });
    this.version(3).stores({ topics: "id", noteTopics: "noteId, topicId" });
    this.version(4).stores({ me: "key" });
  }
}
