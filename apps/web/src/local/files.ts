import type { SupabaseClient } from "@supabase/supabase-js";
import type { LocalDb } from "./db";

const MAX_SIDE = 2000;
export class ImageError extends Error {}

/** Redraws the picture smaller. This also drops the location that phones store in photos. */
export async function shrinkImage(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new ImageError("That file is not a picture this browser can read. Try a PNG or JPEG.");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  // A browser without WebP support returns a PNG here, which is also allowed.
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.85));
  if (!blob) throw new ImageError("The picture could not be saved. Try a smaller one.");
  return blob;
}

/** Sends pictures whose note is already on the server. */
export async function uploadFiles(db: LocalDb, supabase: SupabaseClient, ownerId: string): Promise<void> {
  const unsent = new Set((await db.outbox.toArray()).map((e) => e.noteId));
  const files = await db.files.filter((f) => f.uploaded === 0 && !f.refused && !unsent.has(f.noteId)).toArray();
  for (const file of files) {
    const path = `${ownerId}/${file.id}`;
    const { error } = await supabase.storage.from("attachments").upload(path, file.blob, { contentType: file.blob.type });
    const status = Number((error as { statusCode?: string } | null)?.statusCode);
    // 409: an earlier try arrived, but its reply was lost.
    if (error && status !== 409) {
      if (![400, 403, 413, 415].includes(status)) throw new Error(`upload: ${error.message}`);
      await db.files.update(file.id, { refused: 1 });
      await db.notices.add({ noteId: file.noteId, kind: "file_refused", title: "" });
      continue;
    }
    const row = await supabase.from("attachments").insert({
      id: file.id, owner_id: ownerId, note_id: file.noteId, storage_path: path, bytes: file.blob.size, mime: file.blob.type,
    });
    if (row.error && row.error.code !== "23505") throw new Error(`attachment: ${row.error.message}`);
    await db.files.update(file.id, { uploaded: 1 });
  }
}

/** Fetches the pictures of a note from another device and keeps them for offline use. */
export async function downloadFiles(db: LocalDb, supabase: SupabaseClient, noteId: string): Promise<void> {
  const { data } = await supabase.from("attachments").select("id, storage_path").eq("note_id", noteId);
  for (const row of data ?? []) {
    if (await db.files.get(row.id)) continue;
    const { data: blob } = await supabase.storage.from("attachments").download(row.storage_path);
    if (blob && (await db.notes.get(noteId))) await db.files.put({ id: row.id, noteId, blob, uploaded: 1, refused: 0 });
  }
}
