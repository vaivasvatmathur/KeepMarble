"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { Loader } from "./loader";

interface Computer { id: string; name: string; last_seen_at: string | null }
interface Open { code: string; device: string | null }
const LOOK_EVERY_MS = 2000;

/** Connects the desktop app. The code is made here and typed there, then confirmed here. */
export function DesktopSettings() {
  const [computers, setComputers] = useState<Computer[]>([]);
  const [open, setOpen] = useState<Open | null>(null);
  const [said, setSaid] = useState("");
  const load = useCallback(async () => {
    const { data } = await supabaseBrowser().from("devices").select("id, name, last_seen_at").eq("kind", "desktop").is("revoked_at", null).order("created_at");
    if (data) setComputers(data);
  }, []);
  useEffect(() => void Promise.resolve().then(load), [load]);

  const waits = open !== null && open.device === null;
  useEffect(() => {
    if (!waits) return;
    const timer = setInterval(async () => {
      const { data, error } = await supabaseBrowser().rpc("pairing_state");
      if (error) return;
      const state = data as { device: string | null } | null;
      if (!state) { setOpen(null); setSaid("The code has ended. Make a new one when you are ready."); }
      else if (state.device) setOpen((now) => now && { ...now, device: state.device });
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [waits]);

  async function start() {
    setSaid("");
    const { data, error } = await supabaseBrowser().rpc("start_pairing");
    if (error) return setSaid(error.code === "KM001" ? "You have reached the computer limit. Disconnect one first." : "No code was made. Try again when you are online.");
    setOpen({ code: (data as { code: string }).code, device: null });
  }
  async function answer(allow: boolean, name = "") {
    const { error } = await supabaseBrowser().rpc("confirm_pairing", { p_allow: allow });
    setOpen(null);
    setSaid(error ? "That did not work. The code may have ended. Make a new one." : allow ? `${name} is connected.` : "No computer was connected.");
    await load();
  }
  async function remove({ id, name }: Computer) {
    const { error } = await supabaseBrowser().rpc("remove_desktop_device", { p_id: id });
    setSaid(error ? "Not disconnected. Try again when you are online." : `${name} is disconnected. It removes its copy the next time it is online.`);
    await load();
  }
  return (
    <section className="flex flex-col gap-4 p-5">
      <div><h2 className="text-xl">Your computers</h2>
        <p className="text-quiet">The desktop app keeps your pins and reminders on your desktop, even offline. <Link href="/download" className="underline">Get the desktop app</Link></p></div>
      {computers.length > 0 && (
        <ul aria-label="Connected computers" className="divide-y divide-line border-y border-line">
          {computers.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 wrap-anywhere">{c.name}<span className="block text-sm text-quiet">{c.last_seen_at ? `Last seen ${new Date(c.last_seen_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}` : "Not seen yet"}</span></span>
              <button className="btn" aria-label={`Disconnect ${c.name}`} onClick={() => void remove(c)}>Disconnect</button></li>
          ))}
        </ul>
      )}
      {open === null && <button className="btn self-start" onClick={() => void start()}>Connect a computer</button>}
      {open?.device === null && (
        <div className="flex flex-col gap-3">
          <p>Type this code in the desktop app. It lasts five minutes.</p>
          <p aria-label={`Code: ${[...open.code].join(" ")}`} role="img" className="font-mono text-3xl tracking-widest">{open.code.slice(0, 4)}-{open.code.slice(4)}</p>
          <div role="status"><Loader>Waiting for your computer…</Loader></div>
          <button className="btn self-start" onClick={() => void answer(false)}>Cancel</button>
        </div>
      )}
      {open?.device && (
        <div role="alertdialog" aria-labelledby="pair-name" aria-describedby="pair-text" className="flex flex-col gap-3">
          <p id="pair-name" className="font-semibold wrap-anywhere">Connect “{open.device}”?</p>
          <p id="pair-text" className="text-quiet">It will see your pinned notes and your reminders, private ones too, and can add notes. Say yes only if you just typed the code there yourself.</p>
          <div className="flex flex-wrap gap-2"><button autoFocus className="btn btn-primary" onClick={() => void answer(true, open.device!)}>Yes, connect it</button><button className="btn" onClick={() => void answer(false)}>No</button></div>
        </div>
      )}
      <p role="status" className="text-sm text-quiet">{said}</p>
    </section>
  );
}
