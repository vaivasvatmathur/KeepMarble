"use client";
import { nextCheck } from "@keepmarble/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { closeAnswered, turnOffPush } from "@/lib/push";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { supabaseTransport } from "@/lib/transport";
import { LocalDb } from "@/local/db";
import { uploadFiles } from "@/local/files";
import { syncOnce } from "@/local/sync";
import { copyTimes, countOpening, waitingSince } from "@/local/time";
import { organise } from "@/local/topics";
import { Opening } from "./loader";

/** "device": the demo, which never sends anything. */
export type SyncState = "saved" | "saving" | "offline" | "problem" | "device";
export interface Store {
  db: LocalDb;
  /** Where the pages live: /app or /demo. */
  base: "/app" | "/demo";
  email: string;
  sync: SyncState;
  signOut: () => Promise<void>;
}
export const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore needs StoreProvider");
  return store;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [person, setPerson] = useState<{ id: string; email: string } | null>(null);
  const [sync, setSync] = useState<SyncState>("saving");
  const db = useMemo(() => (person ? new LocalDb(person.id) : null), [person]);
  const running = useRef(false);
  const again = useRef(false);
  /** How quiet or how broken things are, for the time to the next check. */
  const pace = useRef({ quiet: 0, failures: 0, revision: -1 });
  const organised = useRef(-1);
  const tried = useRef(new Set<string>());

  useEffect(() => {
    // Reads the stored session, so it also works with no connection.
    void supabaseBrowser().auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (user) setPerson({ id: user.id, email: user.email ?? "" });
      else router.replace("/sign-in");
    });
  }, [router]);

  useEffect(() => {
    if (db) void countOpening(db);
  }, [db]);

  const run = useCallback(async () => {
    if (!db || !person) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    const work = async () => {
      do {
        again.current = false;
        if (!navigator.onLine) return setSync("offline");
        setSync("saving");
        try {
          await syncOnce(db, supabaseTransport(supabaseBrowser()));
          await uploadFiles(db, supabaseBrowser(), person.id);
          setSync("saved");
        } catch (error) {
          console.warn("Sync did not finish", error);
          pace.current.failures++;
          return setSync(navigator.onLine ? "problem" : "offline");
        }
        // New words need passages embedded and perhaps a topic. A failure only delays that.
        const revision = (await db.meta.get("revision"))?.value ?? 0;
        pace.current = { quiet: revision === pace.current.revision ? pace.current.quiet + 1 : 0, failures: 0, revision };
        if (organised.current !== revision) {
          organised.current = revision;
          await copyTimes(db, supabaseBrowser()).then(async () => closeAnswered(new Set((await db.reminders.toArray()).filter((r) => waitingSince(r, Date.now())).map((r) => r.id))))
            .catch((error: unknown) => {
              organised.current = -1;
              console.warn("Reminders were not updated", error);
            });
          // Not awaited: reading new words can take seconds, and the next change should not wait for it.
          void navigator.locks.request(`organise-${db.name}`, { ifAvailable: true }, async (lock) => {
            if (!lock) throw new Error("Another one is running");
            await organise(db, supabaseBrowser());
          }).catch((error: unknown) => {
            organised.current = -1;
            console.warn("Topics were not updated", error);
          });
        }
        // Each link is read once per visit; a page that failed is not asked again and again.
        // A link saved during this sync waits for the next one, once the server has it.
        const unsent = new Set((await db.outbox.toArray()).map((e) => e.noteId));
        const links = await db.notes
          .filter((n) => Boolean(n.url) && !unsent.has(n.id) && !n.site_name && !n.is_private && !n.deleted_at && !tried.current.has(n.id))
          .limit(3).toArray();
        for (const { id } of links) {
          tried.current.add(id);
          const res = await fetch("/api/enrich", {
            method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ noteId: id }),
          }).catch(() => null);
          if (res?.ok && (await res.json()).status === "read") again.current = true;
        }
      } while (again.current);
    };
    try {
      // One tab syncs at a time; they share the same outbox.
      await navigator.locks.request(`sync-${db.name}`, work);
    } finally {
      running.current = false;
    }
  }, [db, person]);

  const waiting = useLiveQuery(async () => {
    const [edit, call] = await Promise.all([db?.outbox.filter((e) => !e.refused).last(), db?.calls.orderBy("seq").last()]);
    return edit || call ? `${edit?.editId} ${call?.seq}` : null;
  }, [db]);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => void run(), 400);
    return () => clearTimeout(timer);
  }, [waiting, run]);

  useEffect(() => {
    const go = () => void run();
    const visible = () => document.visibilityState === "visible" && go();
    const back = () => {
      pace.current.quiet = 0;
      visible();
    };
    const offline = () => setSync("offline");
    const first = setTimeout(go);
    let poll: ReturnType<typeof setTimeout>;
    const plan = () => {
      poll = setTimeout(() => {
        visible();
        plan();
      }, nextCheck(pace.current.quiet, pace.current.failures, Math.random()));
    };
    plan();
    addEventListener("online", go);
    addEventListener("offline", offline);
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(first);
      clearTimeout(poll);
      removeEventListener("online", go);
      removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", back);
    };
  }, [run]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/serwist/sw.js", { scope: "/" }).catch((error: unknown) => {
        console.warn("Offline start is not available", error);
      });
    }
  }, []);

  if (!db || !person) return <Opening>Opening your notes…</Opening>;
  const signOut = async () => {
    await turnOffPush(supabaseBrowser()).catch(() => undefined);
    await supabaseBrowser().auth.signOut({ scope: "local" });
    await db.delete();
    location.assign("/sign-in");
  };
  // Never says saved while a change is still waiting to be sent.
  const shown = waiting && sync === "saved" ? "saving" : sync;
  return <StoreContext value={{ db, base: "/app", email: person.email, sync: shown, signOut }}>{children}</StoreContext>;
}
