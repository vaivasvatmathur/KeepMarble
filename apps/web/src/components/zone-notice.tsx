"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { deviceZone, setTimezone } from "@/local/me";
import { Spin } from "./loader";
import { useStore } from "./store";

/** A person who travels decides what 9:00 means. Reminders never move by themselves. */
export function ZoneNotice() {
  const { db, sync } = useStore();
  const here = deviceZone();
  const zone = useLiveQuery(async () => (await db.me.get("me"))?.timezone, [db]);
  const any = useLiveQuery(() => db.reminders.count(), [db]);
  const [busy, setBusy] = useState(false);
  const differs = Boolean(zone) && zone !== here && sync === "saved" && any !== undefined;
  // With nothing to move there is nothing to ask.
  useEffect(() => {
    if (differs && any === 0) void setTimezone(db, supabaseBrowser(), here, false).catch(() => undefined);
  }, [differs, any, db, here]);
  if (!differs || !any) return null;
  const choose = (move: boolean) => {
    setBusy(true);
    void setTimezone(db, supabaseBrowser(), here, move).catch(() => undefined).then(() => setBusy(false));
  };
  const name = here.split("/").at(-1)!.replaceAll("_", " ");
  return (
    <section aria-label="Time zone" className="panel mx-4 mt-6 flex flex-wrap items-center gap-3 p-4 md:mx-8">
      <p className="flex-1 basis-64">This device is on {name} time. Should your reminders move with you, so that 9:00 stays 9:00 here?</p>
      <button className="btn btn-primary" disabled={busy} onClick={() => choose(true)}>{busy && <Spin />}Move them</button>
      <button className="btn" disabled={busy} onClick={() => choose(false)}>Leave them</button>
    </section>
  );
}
