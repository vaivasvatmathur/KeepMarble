"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { nameOf } from "@/lib/marble-of";
import { searchLocal } from "@/local/notes";
import { useStore } from "./store";
import { setTourStep } from "./tour";

interface Item { id: string; label: string; kind: string; run: () => void }

export function Palette() {
  const { db } = useStore();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const notes = useLiveQuery(() => db.notes.filter((n) => !n.deleted_at).toArray(), [db]) ?? [];

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      if (dialog.current?.open) dialog.current.close();
      else dialog.current?.showModal();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const go = (href: string) => () => router.push(href);
  const actions: Item[] = [
    { id: "new", label: "Save a new note", kind: "Action", run: () => { router.push("/app"); setTimeout(() => document.getElementById("capture")?.focus(), 100); } },
    { id: "tray", label: "Go to the tray", kind: "Action", run: go("/app") },
    { id: "today", label: "See today", kind: "Action", run: go("/app/today") },
    { id: "ask", label: "Ask your notes", kind: "Action", run: go("/app/ask") },
    { id: "settings", label: "Open settings", kind: "Action", run: go("/app/settings") },
    { id: "tour", label: "Start the tour", kind: "Action", run: () => void setTourStep(db, 1) },
  ];
  const wanted = query.trim().toLowerCase();
  const items: Item[] = [
    ...actions.filter((a) => a.label.toLowerCase().includes(wanted)),
    ...(wanted ? searchLocal(notes, wanted).slice(0, 8).map((n) => ({ id: n.id, label: nameOf(n), kind: "Note", run: go(`/app/note?id=${n.id}`) })) : []),
  ];
  const active = Math.min(at, items.length - 1);
  const choose = (item: Item | undefined) => {
    if (!item) return;
    dialog.current?.close();
    item.run();
  };
  const onKey = (e: KeyboardEvent) => {
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (move) {
      e.preventDefault();
      setAt((active + move + items.length) % Math.max(1, items.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(items[active]);
    }
  };
  return (
    <>
      <button className="btn find min-w-0 flex-[1_1_9rem] justify-start overflow-hidden rounded-full font-normal text-quiet" onClick={() => dialog.current?.showModal()}><Search size={16} aria-hidden /><span className="truncate">Find a note or do something</span><kbd className="ml-auto hidden flex-none rounded-md border border-line px-1.5 py-0.5 font-sans text-xs lg:inline">Ctrl K</kbd></button>
      <dialog ref={dialog} aria-label="Find a note or do something" onClose={() => { setQuery(""); setAt(0); }}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="panel mx-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] p-0 text-text shadow-2xl backdrop:bg-black/50">
        <div className="flex flex-col gap-2 p-3">
          <input autoFocus role="combobox" aria-label="Find a note or do something" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list"
            aria-activedescendant={items[active] ? `palette-${items[active].id}` : undefined}
            className="w-full bg-transparent px-3 py-2 text-lg outline-none" value={query} onChange={(e) => { setQuery(e.target.value); setAt(0); }} onKeyDown={onKey} />
          <ul id="palette-list" role="listbox" aria-label="Results" className="max-h-80 overflow-y-auto border-t border-line pt-2">
            {items.map((item, i) => (
              <li key={item.id} id={`palette-${item.id}`} role="option" aria-selected={i === active} onClick={() => choose(item)} onPointerMove={() => setAt(i)}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-control px-3 aria-selected:bg-surface aria-selected:font-medium">
                <span className="truncate">{item.label}</span><span className="text-sm font-normal text-quiet">{item.kind}</span>
              </li>
            ))}
          </ul>
          <p role="status" className={items.length ? "sr-only" : "px-3 py-2"}>{items.length ? `${items.length} results` : "Nothing matches."}</p>
        </div>
      </dialog>
    </>
  );
}
