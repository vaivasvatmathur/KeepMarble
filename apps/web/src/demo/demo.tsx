"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Ask } from "@/components/ask";
import { Brand } from "@/components/brand";
import type { MarbleTrayHandle } from "@/components/marble-tray";
import { Loader } from "@/components/loader";
import { StoreContext, type Store } from "@/components/store";
import { Tray } from "@/components/tray";
import { Wordmark } from "@/components/wordmark";
import { LocalDb } from "@/local/db";
import { deviceZone } from "@/local/me";
import { preparedAnswers, sampleNotes, sampleTimes } from "./sample";

async function fill(db: LocalDb, again = false): Promise<void> {
  await db.transaction("rw", [db.notes, db.outbox, db.files, db.meta, db.reminders, db.expiries, db.calls], async () => {
    if (!again && (await db.meta.get("filled-2"))) return;
    await Promise.all([db.notes.clear(), db.outbox.clear(), db.files.clear(), db.meta.clear(), db.reminders.clear(), db.expiries.clear(), db.calls.clear()]);
    const notes = sampleNotes(Date.now()), times = sampleTimes(notes, deviceZone());
    await db.notes.bulkAdd(notes.map((n) => ({ ...n, marks: n.marks?.topic ? { topic: n.marks.topic } : {} })));
    await Promise.all([db.reminders.bulkAdd(times.reminders), db.expiries.bulkAdd(times.expiries)]);
    await db.meta.put({ key: "filled-2", value: 1 });
  });
}

/** The real app parts on a local database. Nothing here can reach the server. */
export function DemoFrame({ children }: { children: ReactNode }) {
  const store = useMemo<Store>(() => ({ db: new LocalDb("demo"), base: "/demo", email: "", sync: "device", signOut: async () => {} }), []);
  const [ready, setReady] = useState(false);
  useEffect(() => void fill(store.db).then(() => setReady(true)), [store]);
  return (
    <StoreContext value={store}>
      <header className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-raised px-4 py-3 md:px-8">
        <Link href="/"><Brand /></Link>
        <p className="text-sm text-quiet"><strong className="font-semibold text-text">Sample tray.</strong> Everything you do here stays on this device.</p>
        <div className="flex md:ml-auto flex-wrap gap-2">
          <button className="btn" onClick={() => void fill(store.db, true)}>Start over</button>
          <Link href="/app" className="btn btn-primary">Use your own tray</Link>
        </div>
      </header>
      <main className="px-4 py-6 md:p-8">{ready ? children : <div role="status" className="grid min-h-[60dvh] place-items-center"><Loader big>Setting out the marbles…</Loader></div>}</main>
      <div className="px-4 pt-10 pb-8 md:px-8"><Wordmark className="mx-auto max-w-6xl" /></div>
    </StoreContext>
  );
}

export function Demo() {
  const marbles = useRef<MarbleTrayHandle>(null);
  const first = useSearchParams().get("q")?.slice(0, 300) ?? "";
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Tray marbles={marbles} />
      <section aria-label="Ask" className="panel self-start p-5 xl:sticky xl:top-8">
        <Ask first={first} prepared={preparedAnswers} onSources={(ids) => marbles.current?.roll(ids)} />
      </section>
    </div>
  );
}
