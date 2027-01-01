"use client";
import { useState } from "react";
import { download, toJson, toMarkdown } from "@/lib/export";
import { turnOffPush } from "@/lib/push";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { notesWithTopics } from "@/local/topics";
import { Confirm } from "./confirm";
import { Spin } from "./loader";
import { useStore } from "./store";

export function YourData() {
  const { db } = useStore();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (kind: "json" | "md") => {
    const notes = await notesWithTopics(db), now = new Date().toISOString();
    if (kind === "json") download(`keepmarble-${now.slice(0, 10)}.json`, "application/json", toJson(notes, now));
    else download(`keepmarble-${now.slice(0, 10)}.md`, "text/markdown", toMarkdown(notes));
  };
  async function leave() {
    setProblem("");
    setBusy(true);
    const supabase = supabaseBrowser();
    const { data: files, error } = await supabase.from("attachments").select("storage_path");
    const paths = (files ?? []).map((f) => f.storage_path as string);
    const removed = !error && (!paths.length || !(await supabase.storage.from("attachments").remove(paths)).error);
    if (!removed || (await supabase.rpc("delete_account")).error) {
      setBusy(false);
      return setProblem("Your account was not deleted. Check your connection, then try again.");
    }
    await turnOffPush(supabase).catch(() => undefined);
    await supabase.auth.signOut({ scope: "local" });
    await db.delete();
    location.assign("/");
  }
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0"><h2 className="text-xl">Your notes are yours</h2><p className="text-quiet">Take a copy whenever you like. It includes private notes, but not pictures.</p></div>
        <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => void save("md")}>Save as Markdown</button><button className="btn" onClick={() => void save("json")}>Save as JSON</button></div>
      </section>
      <section className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0"><h2 className="text-xl">Delete your account</h2><p className="text-quiet">Removes your notes, pictures, answers and shared links from our server and this device.</p>
          {problem && <p role="alert" className="mt-1 text-alert">{problem}</p>}</div>
        <button className="btn btn-danger" disabled={busy} onClick={() => setAsking(true)}>{busy && <Spin />}{busy ? "Deleting…" : "Delete account"}</button>
      </section>
      {asking && <Confirm title="Delete your account for good?" detail="All your notes, pictures, answers and shared links will be removed. This cannot be undone. Save a copy first if you want one."
        action="Delete everything" onClose={() => setAsking(false)} onConfirm={() => void leave()} />}
    </>
  );
}
