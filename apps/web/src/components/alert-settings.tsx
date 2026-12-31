"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { saveTimes } from "@/local/me";
import { PushSwitch } from "./push-switch";
import { Tick } from "./reminder-dialog";
import { useStore } from "./store";

interface Times { quietStart: string | null; quietEnd: string | null; smart: boolean }
interface Device { id: string; name: string }
export function AlertSettings() {
  const { db } = useStore();
  const saved = useLiveQuery(() => db.me.get("me"), [db]);
  // A switch moves when it is pressed, not when the saving is done.
  const [draft, setDraft] = useState<Partial<Times>>({});
  const me = saved && { ...saved, ...draft };
  const [devices, setDevices] = useState<Device[]>([]);
  const [said, setSaid] = useState("");
  const load = useCallback(async () => {
    const { data } = await supabaseBrowser().from("devices").select("id, name").eq("kind", "web_push").order("created_at");
    setDevices(data ?? []);
  }, []);
  useEffect(() => void Promise.resolve().then(load), [load]);
  if (!me) return null;
  const save = (change: Partial<Times>) => {
    setDraft({ ...draft, ...change });
    void saveTimes(db, supabaseBrowser(), { quietStart: me.quietStart, quietEnd: me.quietEnd, smart: me.smart, ...change })
      .then(() => setSaid("Saved"), () => { setDraft({}); setSaid("Not saved. Try again when you are online."); });
  };
  const quiet = me.quietStart !== null;
  return (
    <section className="flex flex-col gap-4 p-5">
      <h2 className="font-semibold">Reminders and notifications</h2>
      <PushSwitch onChange={() => void load()} />
      {devices.length > 0 && (
        <ul aria-label="Devices that notify you" className="divide-y divide-line border-y border-line">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-2">{d.name}
              <button className="btn" aria-label={`Stop notifying ${d.name}`} onClick={() => void supabaseBrowser().rpc("remove_push_device", { p_id: d.id }).then(load)}>Stop</button></li>
          ))}
        </ul>
      )}
      <Tick checked={quiet} onChange={(on) => save(on ? { quietStart: "22:00", quietEnd: "07:00" } : { quietStart: null, quietEnd: null })} label="Quiet hours" text="Hold notifications until they end. Urgent reminders still come through." />
      {quiet && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2">From <input type="time" className="field w-auto!" defaultValue={me.quietStart!} onBlur={(e) => e.target.value && save({ quietStart: e.target.value })} /></label>
          <label className="flex items-center gap-2">to <input type="time" className="field w-auto!" defaultValue={me.quietEnd!} onBlur={(e) => e.target.value && save({ quietEnd: e.target.value })} /></label>
        </div>
      )}
      <Tick checked={me.smart} onChange={(smart) => save({ smart })} label="Suggest a time" text="Offer the hour when you usually open Keepmarble. The hours are counted on this device only." />
      <p role="status" className="text-sm text-quiet">{said}</p>
    </section>
  );
}
