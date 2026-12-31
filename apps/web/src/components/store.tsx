"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { supabaseTransport } from "@/lib/transport";
import { LocalDb } from "@/local/db";
import { uploadFiles } from "@/local/files";
import { syncOnce } from "@/local/sync";
import { organise } from "@/local/topics";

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

const POLL_MS = 20_000;

export function StoreProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [person, setPerson] = useState<{ id: string; email: string } | null>(null);
  const [sync, setSync] = useState<SyncState>("saving");
  const db = useMemo(() => (person ? new LocalDb(person.id) : null), [person]);
  const running = useRef(false);
  const again = useRef(false);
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
          return setSync(navigator.onLine ? "problem" : "offline");
        }
        // New words need passages embedded and perhaps a topic. A failure only delays that.
        const revision = (await db.meta.get("revision"))?.value ?? 0;
        if (organised.current !== revision) {
          organised.current = revision;
          await organise(db, supabaseBrowser()).catch((error: unknown) => {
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

  const waiting = useLiveQuery(() => db?.outbox.filter((e) => !e.refused).last(), [db]);
  useEffect(() => {
    if (!waiting?.editId) return;
    const timer = setTimeout(() => void run(), 400);
    return () => clearTimeout(timer);
  }, [waiting?.editId, run]);

  useEffect(() => {
    const go = () => void run();
    const visible = () => document.visibilityState === "visible" && go();
    const offline = () => setSync("offline");
    const first = setTimeout(go);
    const poll = setInterval(visible, POLL_MS);
    addEventListener("online", go);
    addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      removeEventListener("online", go);
      removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [run]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/serwist/sw.js", { scope: "/" }).catch((error: unknown) => {
        console.warn("Offline start is not available", error);
      });
    }
  }, []);

  if (!db || !person) return <p className="p-6 text-quiet">Opening your notes…</p>;
  const signOut = async () => {
    await supabaseBrowser().auth.signOut({ scope: "local" });
    await db.delete();
    location.assign("/sign-in");
  };
  // Never says saved while a change is still waiting to be sent.
  const shown = waiting && sync === "saved" ? "saving" : sync;
  return <StoreContext value={{ db, base: "/app", email: person.email, sync: shown, signOut }}>{children}</StoreContext>;
}
