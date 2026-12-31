"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useState, useSyncExternalStore } from "react";
import { Confirm } from "./confirm";
import { useStore } from "./store";
import { setTourStep } from "./tour";

const themes = [["system", "Same as this device"], ["light", "Light"], ["dark", "Dark"]] as const;
const onTheme = (done: () => void) => {
  addEventListener("theme", done);
  return () => removeEventListener("theme", done);
};
const readTheme = () => localStorage.getItem("theme") ?? "system";
function setTheme(theme: string) {
  localStorage.setItem("theme", theme);
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  dispatchEvent(new Event("theme"));
}

export function SettingsPage() {
  const { db, email, signOut } = useStore();
  const theme = useSyncExternalStore(onTheme, readTheme, () => "system");
  const unsent = useLiveQuery(async () => (await db.outbox.count()) + (await db.files.where("id").above("").and((f) => !f.uploaded).count()), [db]) ?? 0;
  const [asking, setAsking] = useState(false);
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <fieldset className="panel p-4">
        <legend className="px-1 font-semibold">Theme</legend>
        {themes.map(([value, label]) => (
          <label key={value} className="flex min-h-11 items-center gap-3">
            <input type="radio" name="theme" className="size-5" checked={theme === value} onChange={() => setTheme(value)} />{label}
          </label>
        ))}
      </fieldset>
      <section className="panel flex flex-col items-start gap-3 p-4">
        <h2 className="font-semibold">Tour</h2>
        <p>Learn the basics by doing them.</p>
        <button className="btn" onClick={() => void setTourStep(db, 1)}>Start the tour</button>
      </section>
      <section className="panel flex flex-col items-start gap-3 p-4">
        <h2 className="font-semibold">Account</h2>
        <p className="break-all">{email}</p>
        <button className="btn" onClick={() => (unsent ? setAsking(true) : void signOut())}>Sign out</button>
      </section>
      {asking && (
        <Confirm title="Sign out before syncing?" detail={`${unsent} ${unsent === 1 ? "change has" : "changes have"} not reached the server. Signing out removes them from this device.`}
          action="Sign out and lose them" onClose={() => setAsking(false)} onConfirm={() => void signOut()} />
      )}
    </div>
  );
}
