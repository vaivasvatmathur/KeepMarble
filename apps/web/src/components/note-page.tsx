"use client";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, ArrowUpRight, Bold, List, ListChecks } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import type { LocalNote } from "@/local/db";
import { editNote, type NotePatch } from "@/local/notes";
import { noteOpened } from "@/local/time";
import { readLink } from "@/lib/links";
import { Loader } from "./loader";
import { Tile } from "./site-logo";
import { Related } from "./related";
import { TopicPicker } from "./topic-picker";
import { NoteImage } from "./note-image";
import { NoteTimes } from "./note-times";
import { useStore } from "./store";

const docFromText = (text: string): JSONContent => ({
  type: "doc",
  content: text.split("\n").map((line) => ({ type: "paragraph", ...(line ? { content: [{ type: "text", text: line }] } : {}) })),
});

export function NotePage() {
  const id = useSearchParams().get("id") ?? "";
  const { db, base } = useStore();
  const note = useLiveQuery(async () => (await db.notes.get(id)) ?? null, [db, id]);
  const here = Boolean(note);
  useEffect(() => {
    if (here && base === "/app") void noteOpened(db, id);
  }, [db, base, id, here]);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Link href={base} className="btn self-start"><ArrowLeft size={16} aria-hidden />Back to the tray</Link>
      {note === undefined && <div role="status" className="grid min-h-[50dvh] place-items-center"><Loader big>Opening the note…</Loader></div>}
      {note === null && <p>This note is not on this device. It may have been deleted.</p>}
      {note && <NoteEditor key={note.id} note={note} />}
      {note && base === "/app" && <Related noteId={note.id} />}
      {note && base === "/app" && <OtherVersions noteId={note.id} />}
    </div>
  );
}

function NoteEditor({ note }: { note: LocalNote }) {
  const { db, base } = useStore();
  const [title, setTitle] = useState(note.title);
  const waiting = useRef<NotePatch>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ownEdit = useRef(note.edit_id);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const patch = waiting.current;
    if (!Object.keys(patch).length) return;
    waiting.current = {};
    await editNote(db, note.id, patch);
    ownEdit.current = (await db.notes.get(note.id))?.edit_id ?? "";
  }, [db, note.id]);
  const change = useCallback((patch: NotePatch) => {
    Object.assign(waiting.current, patch);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 500);
  }, [flush]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, protocols: ["http", "https"], defaultProtocol: "https" } }),
      TaskList,
      TaskItem.configure({ nested: true }),
    ],
    content: (note.body_json as JSONContent | null) ?? docFromText(note.body_text),
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "Note text" } },
    onUpdate: ({ editor: e }) => {
      const body = { body_json: e.getJSON(), body_text: e.getText({ blockSeparator: "\n" }) };
      if (note.kind === "link" || note.kind === "image") return change(body);
      change({ ...body, kind: JSON.stringify(body.body_json).includes('"taskItem"') ? "checklist" : "text" });
    },
  });

  // Another device changed the note: show it, unless this person is typing.
  useEffect(() => {
    if (!editor || note.edit_id === ownEdit.current || Object.keys(waiting.current).length) return;
    void db.outbox.where("noteId").equals(note.id).count().then((unsent) => {
      if (unsent || Object.keys(waiting.current).length) return;
      ownEdit.current = note.edit_id;
      setTitle(note.title);
      editor.commands.setContent((note.body_json as JSONContent | null) ?? docFromText(note.body_text), { emitUpdate: false });
    });
  }, [db, editor, note]);

  useEffect(() => {
    const save = () => void flush();
    addEventListener("pagehide", save);
    return () => {
      removeEventListener("pagehide", save);
      save();
    };
  }, [flush]);

  return (
    <article className="panel flex flex-col gap-4 px-5 py-6 md:px-10 md:py-9">
      <h1 className="sr-only">{note.title || "Untitled note"}</h1>
      <label htmlFor="title" className="sr-only">Title</label>
      <input id="title" value={title} maxLength={500} placeholder="Title" onChange={(e) => { setTitle(e.target.value); change({ title: e.target.value }); }}
        className="w-full bg-transparent font-display text-[2.25rem] leading-tight" />
      {!note.deleted_at && <NoteTimes note={note} />}
      {base === "/app" && <TopicPicker noteId={note.id} />}
      {note.url && <NoteLink url={note.url} siteName={note.site_name} />}
      {note.kind === "image" && <NoteImage noteId={note.id} alt={note.title || "Saved picture"} className="max-h-[70vh] self-start rounded-panel" />}
      {note.summary && <p className="text-quiet">{note.summary}</p>}
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} className="editor" />
    </article>
  );
}

/** The editor's own focus() waits for the next frame, and letters typed before it are lost. So each button focuses at once. */
function NoteLink({ url, siteName }: { url: string; siteName: string | null }) {
  const link = readLink(url);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="link-row">
      {link && <Tile colour={link.site.colour} site={link.site} size="2.5rem" />}
      <span className="min-w-0 flex-1">{link && <span className="block font-semibold">{link.site.letters && siteName ? siteName : link.site.name}<span className="font-normal text-quiet"> · {link.what}{link.detail && ` · ${link.detail}`}</span></span>}<span className="block truncate text-sm text-quiet underline">{url}</span></span>
      <ArrowUpRight size={18} aria-hidden className="flex-none text-quiet" />
    </a>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const tools = [
    { label: "Bold", icon: Bold, mark: "bold", run: () => editor.chain().focus().toggleBold().run() },
    { label: "Bullet list", icon: List, mark: "bulletList", run: () => editor.chain().focus().toggleBulletList().run() },
    { label: "Checklist", icon: ListChecks, mark: "taskList", run: () => editor.chain().focus().toggleTaskList().run() },
  ];
  return (
    <div role="group" aria-label="Formatting" className="flex gap-1 border-y border-line py-1">
      {tools.map(({ label, icon: Icon, mark, run }) => (
        <button key={label} className="icon-btn" aria-label={label} aria-pressed={editor.isActive(mark)} onClick={() => { editor.view.focus(); run(); }}><Icon size={18} aria-hidden /></button>
      ))}
    </div>
  );
}

interface Version { id: string; edited_at: string; content: { title: string; body_text: string; body_json: unknown } }

function OtherVersions({ noteId }: { noteId: string }) {
  const { db, sync } = useStore();
  const [versions, setVersions] = useState<Version[]>([]);
  useEffect(() => {
    if (sync !== "saved") return;
    let live = true;
    void supabaseBrowser().from("note_versions").select("id, edited_at, content").eq("note_id", noteId).order("edited_at", { ascending: false })
      .then(({ data }) => { if (live && data) setVersions(data as Version[]); });
    return () => { live = false; };
  }, [noteId, sync]);
  if (!versions.length) return null;
  return (
    <section aria-labelledby="versions" className="flex flex-col gap-2">
      <h2 id="versions" className="text-2xl">Other versions</h2>
      <p className="text-quiet">This note was edited in two places. These versions are kept for 30 days.</p>
      {versions.map((v) => (
        <details key={v.id} className="panel p-4">
          <summary>{v.content.title || "Untitled note"}, edited {new Date(v.edited_at).toLocaleString()}</summary>
          <p className="my-3 wrap-anywhere whitespace-pre-wrap">{v.content.body_text}</p>
          <button className="btn" onClick={() => void editNote(db, noteId, { title: v.content.title, body_text: v.content.body_text, body_json: v.content.body_json ?? null })}>Use this version</button>
        </details>
      ))}
    </section>
  );
}
