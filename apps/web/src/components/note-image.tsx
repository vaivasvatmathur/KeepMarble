"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { downloadFiles } from "@/local/files";
import { useStore } from "./store";

export function NoteImage({ noteId, alt, className }: { noteId: string; alt: string; className?: string }) {
  const { db, sync } = useStore();
  const file = useLiveQuery(async () => (await db.files.where("noteId").equals(noteId).first()) ?? null, [db, noteId]);
  const url = useMemo(() => (file ? URL.createObjectURL(file.blob) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => {
    if (file === null && sync === "saved") void downloadFiles(db, supabaseBrowser(), noteId);
  }, [db, file, noteId, sync]);
  if (!url) return file === null ? <p className="text-sm text-quiet">The picture is not on this device yet.</p> : null;
  return <img src={url} alt={alt} className={className} />;
}
