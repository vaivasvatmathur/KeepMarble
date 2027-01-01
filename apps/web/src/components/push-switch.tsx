"use client";
import { useEffect, useState } from "react";
import { pushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { Spin } from "./loader";

const words: Record<PushState, string> = {
  on: "This device will notify you.",
  off: "Notifications are off on this device. Reminders still show in the app.",
  blocked: "Notifications are blocked. Allow them for this site in your browser’s settings.",
  install_first: "On iPhone and iPad, first add Keepmarble to your Home Screen: tap Share, then Add to Home Screen. Open it from there and come back here.",
  unsupported: "This browser cannot show notifications. Reminders still show in the app.",
};

export function PushSwitch({ onChange }: { onChange?: () => void }) {
  const [state, setState] = useState<PushState | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => void pushState().then(setState), []);
  if (!state) return null;
  const change = async (work: () => Promise<PushState>) => {
    setProblem("");
    setBusy(true);
    try {
      setState(await work());
      onChange?.();
    } catch (error) {
      console.warn("Notifications were not changed", error);
      setProblem("That did not work. Check your connection, then try again.");
      setState(await pushState());
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p role="status" className="min-w-0 flex-1 basis-52 text-sm text-quiet">{words[state]}{problem && <span className="block text-alert">{problem}</span>}</p>
      {state === "off" && <button type="button" className="btn" disabled={busy} onClick={() => void change(() => turnOnPush(supabaseBrowser()))}>{busy && <Spin />}Turn on notifications</button>}
      {state === "on" && <button type="button" className="btn" disabled={busy} onClick={() => void change(async () => { await turnOffPush(supabaseBrowser()); return pushState(); })}>{busy && <Spin />}Turn off</button>}
    </div>
  );
}
