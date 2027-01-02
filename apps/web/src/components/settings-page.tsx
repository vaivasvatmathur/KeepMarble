"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { AlertSettings } from "./alert-settings";
import { Confirm } from "./confirm";
import { DesktopSettings } from "./desktop-settings";
import { NameSetting } from "./name-setting";
import { useStore } from "./store";
import { TopicSettings } from "./topic-settings";
import { setTourStep } from "./tour";
import { WatchTour } from "./tour-video";
import { Usage } from "./usage";
import { YourData } from "./your-data";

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
  const unsent = useLiveQuery(async () => (await db.outbox.count()) + (await db.calls.where("name").notEqual("open_note").count()) + (await db.files.where("id").above("").and((f) => !f.uploaded).count()), [db]) ?? 0;
  const [asking, setAsking] = useState(false);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className="screen-title">Settings</h1>
      <div className="panel divide-y divide-line">
        <NameSetting />
        <fieldset className="p-5">
          <legend className="float-left mb-3 w-full display text-xl">Theme</legend>
          <div className="clear-both flex flex-wrap gap-2">
            {themes.map(([value, label]) => (
              <label key={value} className="btn cursor-pointer has-checked:border-accent has-checked:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)">
                <input type="radio" name="theme" className="size-4" checked={theme === value} onChange={() => setTheme(value)} />{label}
              </label>
            ))}
          </div>
        </fieldset>
        <AlertSettings />
        <DesktopSettings />
        <TopicSettings />
        <Usage />
        <Row title="Tour" text="Learn the basics by doing them."><div className="flex flex-wrap gap-2"><WatchTour /><button className="btn" onClick={() => void setTourStep(db, 1)}>Start the tour</button></div></Row>
        <Row title="Account" text={email}><button className="btn" onClick={() => (unsent ? setAsking(true) : void signOut())}>Sign out</button></Row>
        <YourData />
      </div>
      {asking && (
        <Confirm title="Sign out before syncing?" detail={`${unsent} ${unsent === 1 ? "change has" : "changes have"} not reached the server. Signing out removes them from this device.`}
          action="Sign out and lose them" onClose={() => setAsking(false)} onConfirm={() => void signOut()} />
      )}
    </div>
  );
}

function Row({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="min-w-0"><h2 className="text-xl">{title}</h2><p className="wrap-anywhere text-quiet">{text}</p></div>
      {children}
    </section>
  );
}
