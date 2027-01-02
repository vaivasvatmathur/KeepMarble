"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowDown, ArrowUp, Plus, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { barOf, choicesFor, filterOf, ownFilter, type Filter, type FilterId } from "@/lib/filters";
import type { LocalNote } from "@/local/db";
import { glowOf, Tile } from "./site-logo";
import { useStore } from "./store";

/** The bar this person set up on this device, null while they use the usual one, or undefined until that is known. */
export function useOwnBar(): FilterId[] | null | undefined {
  const { db } = useStore();
  return useLiveQuery(async () => (await db.bar.get("filters"))?.ids ?? null, [db]);
}

/** `notes` are all that could show now, before this filter. */
export function FilterBar({ notes, every, chosen, onChoose }: { notes: readonly LocalNote[]; every: readonly LocalNote[]; chosen: FilterId; onChoose: (id: FilterId) => void }) {
  const own = useOwnBar();
  const [editing, setEditing] = useState(false);
  const bar = barOf(own, every);
  const gone = chosen !== "all" && !bar.some((f) => f.id === chosen);
  // A filter that left the bar must not go on hiding notes.
  useEffect(() => { if (gone) onChoose("all"); }, [gone, onChoose]);
  return (
    <div className="filters">
      <ul aria-label="Filters" className={own === undefined ? "filters-row invisible" : "filters-row"}>
        {bar.map((f) => {
          const count = notes.filter(f.test).length;
          return (
            <li key={f.id}>
              <button className="filter" aria-pressed={chosen === f.id} data-empty={count === 0 || undefined} style={{ "--tile": glowOf(f.colour) } as CSSProperties}
                onClick={() => onChoose(chosen === f.id ? "all" : f.id)}>
                <Tile colour={f.colour} site={f.site} icon={f.icon} /><span className="max-w-40 truncate">{f.name}</span> <Count value={count} />
              </button>
            </li>
          );
        })}
        <li><button className="filter filter-edit" onClick={() => setEditing(true)}><SlidersHorizontal size={16} strokeWidth={2} aria-hidden />Edit bar</button></li>
      </ul>
      {editing && <EditBar bar={bar.slice(1)} every={every} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** It answers when it changes, not when it first appears. */
function Count({ value }: { value: number }) {
  const [first] = useState(value);
  return <span key={value} className={`filter-count ${value === first ? "" : "pops"}`}>{value}</span>;
}

function EditBar({ bar, every, onClose }: { bar: Filter[]; every: readonly LocalNote[]; onClose: () => void }) {
  const { db } = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  const [said, setSaid] = useState("");
  useEffect(() => ref.current?.showModal(), []);
  const ids = bar.map((f) => f.id);
  const keep = (next: FilterId[], words: string) => {
    void db.bar.put({ key: "filters", ids: next });
    setSaid(words);
  };
  const move = (i: number, by: number) => {
    const next = [...ids];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    keep(next, `${bar[i]!.name} moved ${by < 0 ? "earlier" : "later"}`);
  };
  const add = (id: FilterId) => {
    const name = filterOf(id)?.name ?? "";
    if (ids.includes(id)) setSaid(`${name} is already on the bar`);
    else keep([...ids, id], `${name} added`);
  };
  const addOwn = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const id = ownFilter(String(new FormData(e.currentTarget).get("own")));
    if (!id) return;
    add(id);
    e.currentTarget.reset();
  };
  return (
    <dialog ref={ref} aria-labelledby="bar-title" onClose={onClose} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="panel m-auto w-[min(44rem,calc(100vw-2rem))] p-0 text-text shadow-2xl backdrop:bg-black/50">
      <div className="flex flex-col gap-6 p-5 md:p-7">
        <div className="flex items-start gap-4">
          <div className="flex-1"><h2 id="bar-title" className="text-3xl">Your filter bar</h2><p className="mt-1 text-quiet">Choose what is on it and in which order. It is kept on this device.</p></div>
          <button className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}><X size={20} aria-hidden /></button>
        </div>
        <form onSubmit={addOwn}>
          <label htmlFor="own" className="font-semibold">Make your own</label>
          <div className="mt-1.5 flex gap-2"><input id="own" name="own" required maxLength={60} autoComplete="off" placeholder="nytimes.com, or a word like recipe" className="field" /><button className="btn btn-primary">Add</button></div>
          <p className="mt-1.5 text-sm text-quiet">A website shows its links. Words show every note that has them.</p>
        </form>
        <section aria-labelledby="bar-on">
          <h3 id="bar-on">On your bar</h3>
          {bar.length === 0 && <p className="mt-2 text-quiet">Only Everything is left. Add something below.</p>}
          <ol className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {bar.map((f, i) => (
              <li key={f.id} className="flex items-center gap-2.5 rounded-control border border-line py-1 pr-1 pl-2.5">
                <Tile colour={f.colour} site={f.site} icon={f.icon} /><span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="flex flex-none">
                  <button className="icon-btn" aria-label={`Move ${f.name} earlier`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} aria-hidden /></button>
                  <button className="icon-btn" aria-label={`Move ${f.name} later`} disabled={i === bar.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} aria-hidden /></button>
                  <button className="icon-btn" data-tone="bin" aria-label={`Take ${f.name} off the bar`} onClick={() => keep(ids.filter((id) => id !== f.id), `${f.name} taken off`)}><X size={16} aria-hidden /></button>
                </span>
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="bar-add">
          <h3 id="bar-add">Add more</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {choicesFor(ids, every).map((f) => <li key={f.id}><button className="filter" style={{ "--tile": glowOf(f.colour) } as CSSProperties} onClick={() => add(f.id)}><span className="sr-only">Add </span><Tile colour={f.colour} site={f.site} icon={f.icon} />{f.name}<Plus size={14} aria-hidden className="text-quiet" /></button></li>)}
          </ul>
        </section>
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <button className="btn" onClick={() => { void db.bar.delete("filters"); setSaid("The usual bar is back"); }}>Use the usual bar</button>
          <p role="status" className="min-w-0 flex-1 text-sm text-quiet">{said}</p>
          <button className="btn btn-primary" onClick={() => ref.current?.close()}>Done</button>
        </div>
      </div>
    </dialog>
  );
}
