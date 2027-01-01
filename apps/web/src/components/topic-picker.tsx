"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useId, useState, type FormEvent } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { copyTopics, nextColour, organise } from "@/local/topics";
import { TopicDot } from "./brand";
import { Spin } from "./loader";
import { useStore } from "./store";

/** Topics change on the server first, because placing a note may move others too. */
export function TopicPicker({ noteId }: { noteId: string }) {
  const { db, sync } = useStore();
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const topics = useLiveQuery(() => db.topics.toCollection().sortBy("name"), [db]) ?? [];
  const current = useLiveQuery(async () => (await db.noteTopics.get(noteId))?.topicId ?? "", [db, noteId]) ?? "";
  const ready = sync === "saved" && !busy;

  async function change(work: () => Promise<string | null>) {
    setBusy(true);
    setProblem((await work().catch(() => "The topic was not changed. Try again when you are online.")) ?? "");
    setBusy(false);
  }
  const place = async (topicId: string | null) => {
    const { error } = await supabaseBrowser().rpc("set_note_topic", { p_note_id: noteId, p_topic_id: topicId });
    if (error) throw error;
    await copyTopics(db, supabaseBrowser());
  };
  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    void change(async () => {
      const supabase = supabaseBrowser();
      const owner = (await supabase.auth.getSession()).data.session?.user.id;
      const { data, error } = await supabase.from("topics").insert({ owner_id: owner, name, colour: nextColour(topics.map((t) => t.colour)) }).select("id").single();
      if (error?.code === "23505") return "You already have a topic with that name.";
      if (error?.code === "KM001") return "You have reached the topic limit. Use one you have.";
      if (error) throw error;
      await place(data.id);
      setAdding(false);
      // Its name may attract other notes.
      await organise(db, supabase);
      return null;
    });
  };
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="flex items-center gap-2 text-quiet"><TopicDot colour={topics.find((t) => t.id === current)?.colour} />Topic</label>
        <select id={id} className="field w-auto! min-w-40 py-1! text-sm" value={current} disabled={!ready}
          onChange={(e) => { const next = e.target.value || null; void change(async () => { await place(next); return null; }); }}>
          <option value="">None</option>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {busy && !adding && <Spin />}
        {!adding && <button className="btn" disabled={!ready} onClick={() => setAdding(true)}>New topic</button>}
      </div>
      {adding && (
        <form onSubmit={add} className="flex flex-wrap items-center gap-2">
          <label htmlFor={`${id}-name`}>Topic name</label>
          <input id={`${id}-name`} name="name" required maxLength={80} autoFocus autoComplete="off" className="field w-auto! min-w-0 flex-1" />
          <button className="btn btn-primary" disabled={!ready}>{busy && <Spin />}Add topic</button>
          <button type="button" className="btn" onClick={() => setAdding(false)}>Cancel</button>
        </form>
      )}
      {problem && <p role="alert" className="text-alert">{problem}</p>}
    </div>
  );
}
