"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useState, type FormEvent } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { saveMe } from "@/local/me";
import { useStore } from "./store";

export function NameSetting() {
  const { db } = useStore();
  const name = useLiveQuery(async () => (await db.me.get("me"))?.name ?? "", [db]);
  const [said, setSaid] = useState("");
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = String(new FormData(e.currentTarget).get("name")).trim();
    void saveMe(db, supabaseBrowser(), next).then(() => setSaid("Saved"), () => setSaid("Not saved. Try again when you are online."));
  };
  if (name === undefined) return null;
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 p-5">
      <label htmlFor="my-name" className="display text-xl">Your name</label>
      <div className="flex gap-2"><input id="my-name" name="name" defaultValue={name} key={name} maxLength={40} autoComplete="given-name" className="field min-w-0 max-w-xs" /><button className="btn min-h-11">Save name</button></div>
      <p role="status" className="text-sm text-quiet">{said || "Only used to greet you."}</p>
    </form>
  );
}
