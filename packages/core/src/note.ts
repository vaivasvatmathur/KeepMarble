import { z } from "zod";

export const noteKinds = ["text", "link", "image", "checklist", "voice"] as const;

/** Everything a person can change about a note, in the shape push_note expects. */
export const noteContent = z.object({
  kind: z.enum(noteKinds),
  title: z.string().max(500),
  body_json: z.unknown().nullable(),
  body_text: z.string().max(200_000),
  url: z.string().max(4000).nullable(),
  is_pinned: z.boolean(),
  is_private: z.boolean(),
  created_at: z.string(),
  deleted_at: z.string().nullable(),
});
export type NoteContent = z.infer<typeof noteContent>;

/** A note as the server returns it. */
export const serverNote = noteContent.extend({
  id: z.string(),
  edit_id: z.string(),
  updated_at: z.string(),
  site_name: z.string().nullable(),
  summary: z.string().nullable(),
});
export type ServerNote = z.infer<typeof serverNote>;

export const pushResult = z.discriminatedUnion("status", [
  z.object({ status: z.literal("purged") }),
  z.object({
    status: z.enum(["applied", "conflict_won", "conflict_lost", "repeated"]),
    note: serverNote.nullable(),
  }),
]);
export type PushResult = z.infer<typeof pushResult>;

export const pullResult = z.object({
  notes: z.array(serverNote),
  purged: z.array(z.string()),
  revision: z.number(),
});
export type PullResult = z.infer<typeof pullResult>;

/** Decides whether captured text is a link: one http(s) address and nothing else. */
export function readCapture(raw: string): Pick<NoteContent, "kind" | "title" | "body_text" | "url"> | null {
  const text = raw.trim();
  if (!text) return null;
  if (/^https?:\/\/\S+$/i.test(text) && URL.canParse(text) && text.length <= 4000) {
    return { kind: "link", title: "", body_text: "", url: text };
  }
  const [first = "", ...rest] = text.split("\n");
  if (first.length > 120) return { kind: "text", title: "", body_text: text.slice(0, 200_000), url: null };
  return { kind: "text", title: first, body_text: rest.join("\n").trim().slice(0, 200_000), url: null };
}
