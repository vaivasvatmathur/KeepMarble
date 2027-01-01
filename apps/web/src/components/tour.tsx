"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import type { LocalDb } from "@/local/db";
import { Spotlight } from "./spotlight";
import { useStore } from "./store";
import { WatchTour } from "./tour-video";

interface Step {
  title: string;
  text: string;
  show: string;
  page: string | ((db: LocalDb) => Promise<string>);
  target: string;
  /** Said beside the thing to press, and beside the way there from another page. */
  point: string;
  way: string;
  wayPoint: string;
  /** Goes up when the person has really done it. */
  count: (db: LocalDb) => Promise<number>;
}
/**
 * The number is what profiles.tour_step stores. Brief and
 * widget (6) join when those features work: a step must be a real action.
 */
const steps: Record<number, Step> = {
  1: {
    title: "Drop a marble", text: "Write anything in the box, then choose Save note. Each note is a marble.",
    show: "Go to the box", page: "/app", target: "#capture", point: "Write your first thought here", way: "nav a[href='/app']", wayPoint: "The tray is here", count: (db) => db.notes.count(),
  },
  2: {
    title: "Pin it", text: "Pinned notes stay first, and their marbles are bigger. Choose the pin under a note.",
    show: "Go to a pin", page: "/app", target: "[data-tour=pin]", point: "Press the pin", way: "nav a[href='/app']", wayPoint: "Your notes are in the tray", count: (db) => db.notes.filter((n) => n.is_pinned).count(),
  },
  3: {
    title: "Ask your notes a question", text: "Use a word from your note. You will see the parts that match.",
    show: "Go to Ask", page: "/app/ask", target: "#question", point: "Type a question here", way: "nav a[href='/app/ask']", wayPoint: "Ask is here", count: async (db) => (await db.meta.get("asked"))?.value ?? 0,
  },
  4: {
    title: "Ask to be reminded", text: "Choose the clock under a note, then a time. Your device asks about notifications only if you turn them on there.",
    show: "Go to a clock", page: "/app", target: "[data-tour=remind]", point: "Press the clock", way: "nav a[href='/app']", wayPoint: "Your notes are in the tray", count: (db) => db.reminders.count(),
  },
  5: {
    title: "Let a note go by itself", text: "Open a note and choose Set a deletion rule. You are warned a day before, and can still keep it.",
    show: "Go to a note", target: "[data-tour=expiry]", point: "Press here to choose when it goes", way: "[data-tour=open], nav a[href='/app']", wayPoint: "Open a note first", count: (db) => db.expiries.count(),
    page: async (db) => {
      const note = await db.notes.orderBy("updated_at").reverse().filter((n) => !n.deleted_at).first();
      return note ? `/app/note?id=${note.id}` : "/app";
    },
  },
};
const numbers = Object.keys(steps).map(Number);
const FINISHED = 7;
/** Shown once after the last step, then stored as finished. */
const LAST_WORD = 6;

export async function setTourStep(db: LocalDb, step: number): Promise<void> {
  await db.meta.put({ key: "tour", value: step });
  // Offline, this device remembers; the profile catches up at the next change.
  const { data } = await supabaseBrowser().auth.getSession();
  if (data.session) await supabaseBrowser().from("profiles").update({ tour_step: step }).eq("owner_id", data.session.user.id);
}

export function Tour() {
  const { db } = useStore();
  const router = useRouter();
  const path = usePathname();
  const stored = useLiveQuery(async () => (await db.meta.get("tour"))?.value ?? null, [db]);
  const current = stored ?? 0;
  const step = steps[current];
  const count = useLiveQuery(async () => (step ? { at: current, value: await step.count(db) } : null), [db, current]);
  const start = useRef<{ at: number; value: number } | null>(null);

  // First visit in this browser: the profile knows if the tour was already done elsewhere.
  useEffect(() => {
    if (stored !== null) return;
    void supabaseBrowser().from("profiles").select("tour_step").maybeSingle().then(async ({ data }) => {
      if (data && !(await db.meta.get("tour"))) await setTourStep(db, data.tour_step || 1);
    });
  }, [db, stored]);

  useEffect(() => {
    if (!count || count.at !== current) return;
    if (start.current?.at !== current) start.current = count;
    else if (count.value > start.current.value) void setTourStep(db, numbers.find((n) => n > current) ?? LAST_WORD);
    else start.current = count;
  }, [count, current, db]);

  const focus = (target: string) => document.querySelector<HTMLElement>(target)?.focus();
  const show = async (s: Step) => {
    const page = typeof s.page === "string" ? s.page : await s.page(db);
    if (document.querySelector(s.target) || path === page) return focus(s.target);
    router.push(page);
    // The page is local, so it is there within a few frames.
    const until = Date.now() + 3000;
    const wait = () => (document.querySelector(s.target) ? focus(s.target) : Date.now() < until && requestAnimationFrame(wait));
    requestAnimationFrame(wait);
  };

  if (!step && current !== LAST_WORD) return null;
  return (
    <>
    {step && <Spotlight key={current} target={step.target} point={step.point} way={step.way} wayPoint={step.wayPoint} />}
    <section aria-label="Tour" className="tour stage relative mx-4 mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-panel px-5 py-4 md:sticky md:top-3 md:mx-8">
      <div role="status" className="min-w-[min(16rem,100%)] flex-1">
        {step ? (
          <>
            <div aria-hidden className="mb-2.5 flex gap-1.5">{numbers.map((n) => <span key={n} className="tour-bead" data-state={n < current ? "done" : n === current ? "now" : "next"} />)}</div>
            <p className="text-sm text-stage-quiet">Step {numbers.indexOf(current) + 1} of {numbers.length}</p>
            <p className="mt-0.5 text-xl font-semibold tracking-tight">{step.title}</p>
            <p className="text-stage-quiet">{step.text}</p>
          </>
        ) : (
          <>
            <p className="font-semibold">That is the tour</p>
            <p>You can start it again in Settings.</p>
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {step && <button className="btn on-stage-primary" onClick={() => void show(step)}>{step.show}</button>}
        {step && <WatchTour className="btn on-stage" />}
        <button className="btn on-stage" onClick={() => void setTourStep(db, FINISHED)}>{step ? "Skip the tour" : "Close"}</button>
      </div>
    </section>
    </>
  );
}
