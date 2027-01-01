"use client";
import { Check, Copy } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { Spin } from "./loader";

interface Shared { id: string; expires_at: string; note_ids: string[] }
const until = new Intl.DateTimeFormat("en", { day: "numeric", month: "long" });

export function ShareTopic({ topicId, name, onClose }: { topicId: string; name: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [links, setLinks] = useState<Shared[]>([]);
  const [made, setMade] = useState("");
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabaseBrowser().from("share_links").select("id, expires_at, note_ids").eq("topic_id", topicId).gt("expires_at", new Date().toISOString()).order("created_at");
    return data ?? [];
  }, [topicId]);
  useEffect(() => {
    dialog.current?.showModal();
    void load().then(setLinks);
  }, [load]);

  async function make(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProblem("");
    const days = Number(new FormData(e.currentTarget).get("days"));
    setBusy(true);
    const { data, error } = await supabaseBrowser().rpc("create_share", { p_topic_id: topicId, p_days: days });
    setBusy(false);
    if (error) {
      return setProblem(error.code === "KM003" ? "Every note in this topic is private or in the bin, so there is nothing to share."
        : error.code === "KM001" ? "You have many links already. Stop one, then try again." : "The link was not made. Check your connection, then try again.");
    }
    setMade(`${location.origin}/s/${data}`);
    setLinks(await load());
  }
  async function stop(id: string) {
    const { error } = await supabaseBrowser().from("share_links").delete().eq("id", id);
    if (error) return setProblem("The link still works. Check your connection, then try again.");
    setMade("");
    setLinks(await load());
  }
  return (
    <dialog ref={dialog} aria-labelledby="share-title" onClose={onClose} className="panel m-auto w-[min(30rem,calc(100vw-2rem))] p-6 text-text shadow-2xl backdrop:bg-black/50">
      <h2 id="share-title" className="text-2xl">Share {name}</h2>
      <p className="mt-2 text-quiet">Anyone with the link can read the notes that are in this topic now. Private notes stay out, and notes you add later are not shared.</p>
      {made ? (
        <div className="mt-5 flex flex-col gap-2">
          <label htmlFor="share-link" className="font-semibold">Your link</label>
          <div className="flex gap-2">
            <input id="share-link" readOnly value={made} className="field min-w-0" onFocus={(e) => e.currentTarget.select()} />
            <button className="btn btn-primary min-h-11" onClick={() => void navigator.clipboard.writeText(made).then(() => setCopied(true), () => setProblem("Copy the link by hand."))}>
              {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="text-sm text-quiet">Copy it now. For your safety we don’t keep the link itself.</p>
        </div>
      ) : (
        <form onSubmit={(e) => void make(e)} className="mt-5 flex flex-col gap-4">
          <fieldset>
            <legend className="font-semibold">The link works for</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {[[1, "1 day"], [7, "7 days"], [30, "30 days"]].map(([days, label]) => (
                <label key={days} className="btn cursor-pointer has-checked:border-accent has-checked:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-(--focus)">
                  <input type="radio" name="days" value={days} defaultChecked={days === 7} className="size-4" />{label}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="btn btn-primary self-start" disabled={busy}>{busy && <Spin />}Make a link</button>
        </form>
      )}
      {problem && <p role="alert" className="mt-3 text-alert">{problem}</p>}
      {links.length > 0 && (
        <section aria-label="Working links" className="mt-6 border-t border-line pt-4">
          <h3 className="text-sm text-quiet">Working links</h3>
          <ul className="mt-1 divide-y divide-line">
            {links.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{l.note_ids.length} {l.note_ids.length === 1 ? "note" : "notes"}, until {until.format(new Date(l.expires_at))}</span>
                <button className="btn" onClick={() => void stop(l.id)}>Stop sharing</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mt-6 flex justify-end"><button className="btn" onClick={() => dialog.current?.close()}>Done</button></div>
    </dialog>
  );
}
