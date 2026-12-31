"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import type { LocalTopic } from "@/local/db";
import { organise } from "@/local/topics";
import { TopicDot } from "./brand";
import { Confirm } from "./confirm";
import { useStore } from "./store";

export function TopicSettings() {
  const { db, sync } = useStore();
  const topics = useLiveQuery(() => db.topics.toCollection().sortBy("name"), [db]) ?? [];
  const [removing, setRemoving] = useState<LocalTopic | null>(null);
  const [said, setSaid] = useState("");
  const change = async (work: PromiseLike<{ error: { code?: string } | null }>, done: string) => {
    const { error } = await work;
    if (error) return setSaid(error.code === "23505" ? "You already have a topic with that name." : "The topic was not changed. Try again when you are online.");
    setSaid(done);
    await organise(db, supabaseBrowser()).catch(() => setSaid(`${done}. It will show here after the next sync.`));
  };
  if (!topics.length) return null;
  return (
    <section className="flex flex-col gap-3 p-5">
      <div><h2 className="font-semibold">Topics</h2><p className="text-quiet">Change a name, or remove a topic. Its notes stay.</p></div>
      <ul className="flex flex-col gap-2">
        {topics.map((t) => (
          <li key={t.id} className="flex items-center gap-3">
            <TopicDot colour={t.colour} />
            <input aria-label={`Name of ${t.name}`} defaultValue={t.name} key={t.name} maxLength={80} disabled={sync !== "saved"} className="field min-w-0 py-1!"
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (!name) e.target.value = t.name;
                else if (name !== t.name) void change(supabaseBrowser().from("topics").update({ name }).eq("id", t.id), `Renamed to ${name}`);
              }} />
            <button className="icon-btn" aria-label={`Remove topic ${t.name}`} disabled={sync !== "saved"} onClick={() => setRemoving(t)}><Trash2 size={16} strokeWidth={1.75} aria-hidden /></button>
          </li>
        ))}
      </ul>
      <p role="status" className="text-sm text-quiet">{said}</p>
      {removing && <Confirm title={`Remove the topic ${removing.name}?`} detail="Its notes stay in your tray without this topic. Links that share it stop working."
        action="Remove topic" onClose={() => setRemoving(null)} onConfirm={() => void change(supabaseBrowser().from("topics").delete().eq("id", removing.id), `Removed ${removing.name}`)} />}
    </section>
  );
}
