"use client";
import { arrange } from "@keepmarble/marbles/arrange";
import type { GlassColour } from "@keepmarble/ui";
import { useLiveQuery } from "dexie-react-hooks";
import { LayoutGrid, List, Lock, LockOpen, Pin, PinOff, RotateCcw, Search, Trash2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type Ref } from "react";
import { bagName, isDue, marbleOf, marbleOfBag, nameOf, wordsFor } from "@/lib/marble-of";
import { useNow } from "@/lib/preferences";
import type { LocalNote } from "@/local/db";
import { deleteForGood, editNote, moveToBin, restore, searchLocal } from "@/local/notes";
import { notesWithTopics } from "@/local/topics";
import { TopicDot } from "./brand";
import { Capture } from "./capture";
import { Confirm } from "./confirm";
import { MarbleTray, type MarbleTrayHandle } from "./marble-tray";
import { NoteImage } from "./note-image";
import { useRelated } from "./related";
import { useStore } from "./store";

export function Tray({ marbles }: { marbles?: Ref<MarbleTrayHandle> }) {
  const { db, base } = useStore();
  const router = useRouter();
  const now = useNow();
  const own = useRef<MarbleTrayHandle>(null);
  const picture = marbles ?? own;
  const [view, setView] = useState<"grid" | "list">("grid");
  const [inBin, setInBin] = useState(false);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [bagId, setBagId] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [deleting, setDeleting] = useState<LocalNote | null>(null);
  const all = useLiveQuery(() => notesWithTopics(db), [db]);
  const related = useRelated(focused);

  const { notes, shown, bag, bags, topics } = useMemo(() => {
    const found = searchLocal((all ?? []).filter((n) => Boolean(n.deleted_at) === inBin), query);
    const names = new Map<string, { colour: GlassColour; count: number }>();
    for (const { marks } of found) if (marks?.topic) names.set(marks.topic.name, { colour: marks.topic.colour, count: (names.get(marks.topic.name)?.count ?? 0) + 1 });
    const here = topic && names.has(topic) ? found.filter((n) => n.marks?.topic?.name === topic) : found;
    const parts = arrange(here.map((note) => ({
      note, id: note.id, topic: note.marks?.topic?.name ?? null, due: isDue(note, now), pinned: note.is_pinned, updated: note.updated_at,
    })));
    const open = parts.bags.find((b) => b.id === bagId);
    const inside = open ? arrange(open.items) : parts;
    return {
      notes: inside.order.map((i) => i.note),
      shown: [...inside.singles.map((i) => marbleOf(i.note, now)), ...inside.bags.map(marbleOfBag)],
      bag: open,
      bags: open ? [] : parts.bags,
      topics: [...names].sort(([a], [b]) => a.localeCompare(b)),
    };
  }, [all, inBin, query, topic, bagId, now]);

  const pin = (n: LocalNote) => {
    void editNote(db, n.id, { is_pinned: !n.is_pinned });
    setSaid(`${n.is_pinned ? "Unpinned" : "Pinned"} ${nameOf(n)}`);
  };
  const bin = (n: LocalNote) => {
    void moveToBin(db, n.id);
    setSaid(`Moved ${nameOf(n)} to the bin`);
  };
  const open = (id: string) => (id.startsWith("bag:") ? setBagId(id) : router.push(`${base}/note?id=${id}`));

  const actionsFor = (n: LocalNote): Action[] => {
    const name = nameOf(n);
    if (inBin) return [
      { label: `Restore ${name}`, icon: RotateCcw, run: () => { void restore(db, n.id); setSaid(`Restored ${name}`); } },
      { label: `Delete ${name} for good`, icon: Trash2, run: () => setDeleting(n) },
    ];
    return [
      { label: `${n.is_pinned ? "Unpin" : "Pin"} ${name}`, icon: n.is_pinned ? PinOff : Pin, tour: "pin", run: () => pin(n) },
      { label: `Make ${name} ${n.is_private ? "not private" : "private"}`, icon: n.is_private ? LockOpen : Lock, run: () => void editNote(db, n.id, { is_private: !n.is_private }) },
      { label: `Move ${name} to the bin`, icon: Trash2, run: () => bin(n) },
    ];
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <h1 className="text-2xl">{inBin ? "Bin" : "Tray"}</h1>
      {!inBin && <Capture onSaved={setSaid} />}
      {shown.length > 0 && (
        <MarbleTray ref={picture} marbles={shown} focused={focused} related={related} onOpen={open} className={`rounded-panel ${shown.length > 12 ? "h-56 md:h-60" : "h-40"}`}
          {...(inBin ? {} : { onZone: (id: string, zone: "pin" | "bin") => {
            const n = notes.find((o) => o.id === id);
            if (!n) return;
            if (zone === "bin") bin(n);
            else if (!n.is_pinned) pin(n);
          } })} />
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-3">
        <div className="relative min-w-[min(12rem,100%)] flex-1">
          <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-quiet" />
          <input type="search" aria-label="Search notes" placeholder="Search notes" value={query} onChange={(e) => { setQuery(e.target.value); setBagId(null); }} className="field pl-9!" />
        </div>
        <button className="icon-btn" aria-pressed={view === "list"} aria-label="Show as a list" onClick={() => setView("list")}><List size={18} strokeWidth={1.75} aria-hidden /></button>
        <button className="icon-btn" aria-pressed={view === "grid"} aria-label="Show as a grid" onClick={() => setView("grid")}><LayoutGrid size={18} strokeWidth={1.75} aria-hidden /></button>
        <button className="btn" onClick={() => { setInBin(!inBin); setBagId(null); setTopic(null); }}>{inBin ? "Back to the tray" : "Open the bin"}</button>
      </div>
      <p role="status" className="sr-only">{said}</p>
      {topics.length > 0 && (
        <ul aria-label="Topics" className="-mx-1 flex flex-wrap gap-1">
          <li><button className="chip" aria-pressed={topic === null} onClick={() => { setTopic(null); setBagId(null); }}>All</button></li>
          {topics.map(([name, { colour, count }]) => (
            <li key={name}><button className="chip" aria-pressed={topic === name} onClick={() => { setTopic(topic === name ? null : name); setBagId(null); }}>
              <TopicDot colour={colour} />{name}<span className="tabular-nums opacity-80">{count}</span>
            </button></li>
          ))}
        </ul>
      )}
      {bag && (
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-semibold">{bagName(bag)}</h2>
          <button className="btn" onClick={() => setBagId(null)}>Show all notes</button>
        </div>
      )}
      {bags.length > 0 && (
        <ul aria-label="Bags" className="flex flex-wrap gap-2">
          {bags.map((b) => <li key={b.id}><button className="btn" onClick={() => setBagId(b.id)}>{bagName(b)}</button></li>)}
        </ul>
      )}
      {all && notes.length === 0 && (
        <p className="py-10 text-center text-quiet">
          {query ? "No notes match. Try fewer words." : inBin ? "The bin is empty." : "Nothing here yet. Save your first thought above."}
        </p>
      )}
      <ul aria-label={inBin ? "Notes in the bin" : "Notes"} className={view === "grid" ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" : "panel divide-y divide-line"}>
        {notes.map((n) => <NoteItem key={n.id} note={n} href={`${base}/note?id=${n.id}`} grid={view === "grid"} now={now} onFocus={setFocused} actions={actionsFor(n)} />)}
      </ul>
      {deleting && (
        <Confirm title="Delete this note for good?" detail={`“${nameOf(deleting)}” will be removed from every device. This cannot be undone.`}
          action="Delete for good" onClose={() => setDeleting(null)}
          onConfirm={() => {
            if (typeof picture === "object") picture?.current?.shatter(deleting.id);
            void deleteForGood(db, deleting.id);
            setSaid("Note deleted for good");
          }} />
      )}
    </div>
  );
}

interface Action { label: string; icon: LucideIcon; tour?: string; run: () => void }
interface ItemProps { note: LocalNote; href: string; grid: boolean; now: number; onFocus: (id: string | null) => void; actions: Action[] }
const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

function NoteItem({ note: n, href, grid, now, onFocus, actions }: ItemProps) {
  const facts = [...wordsFor(n, now), ...(n.site_name ? [n.site_name] : [])];
  const text = n.summary || n.body_text;
  const title = <Link href={href} className={`font-semibold wrap-anywhere hover:underline ${grid ? "" : "md:truncate"}`}>{nameOf(n)}</Link>;
  const buttons = (
    <div className="flex flex-none">
      {actions.map(({ label, icon: Icon, tour, run }) => (
        <button key={label} className="icon-btn" data-tour={tour} aria-label={label} title={label} onClick={run}><Icon size={16} strokeWidth={1.75} aria-hidden /></button>
      ))}
    </div>
  );
  const meta = (
    <p className="flex min-w-0 items-center gap-2 text-[0.8125rem] text-quiet">
      <TopicDot colour={n.marks?.topic?.colour} />
      <span>{facts.length ? facts.join(" · ") : day.format(new Date(n.updated_at))}</span>
    </p>
  );
  const focus = { onFocus: () => onFocus(n.id), onBlur: () => onFocus(null) };
  if (!grid) {
    return (
      <li {...focus} className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 py-2 pr-2 pl-4 hover:bg-surface md:flex-nowrap">
        <div className="flex min-w-0 flex-1 basis-60 flex-col md:flex-row md:items-baseline md:gap-3">
          {title}
          {text && <span className="truncate text-sm text-quiet">{text}</span>}
        </div>
        {meta}
        {buttons}
      </li>
    );
  }
  return (
    <li {...focus} className="panel flex min-w-0 flex-col transition-shadow hover:shadow-(--lift)">
      {n.kind === "image" && <NoteImage noteId={n.id} alt="" className="max-h-48 w-full rounded-t-[9px] object-cover" />}
      <div className="flex flex-1 flex-col gap-1 px-4 pt-3.5">
        {title}
        {text && <p className="line-clamp-3 text-sm wrap-anywhere text-quiet">{text}</p>}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 py-1.5 pr-1.5 pl-4">{meta}<div className="ml-auto">{buttons}</div></div>
    </li>
  );
}
