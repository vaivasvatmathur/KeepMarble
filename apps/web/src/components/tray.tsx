"use client";
import { arrange } from "@keepmarble/marbles/arrange";
import { glass, type GlassColour } from "@keepmarble/ui";
import { useLiveQuery } from "dexie-react-hooks";
import { AlarmClock, LayoutGrid, List, Lock, LockOpen, Pin, PinOff, RotateCcw, Search, Share2, Trash2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type CSSProperties, type Ref } from "react";
import { bagName, isDue, marbleOf, marbleOfBag, nameOf, wordsFor } from "@/lib/marble-of";
import { greeting, weekBounds, weekLine } from "@/lib/kind-words";
import { useNow } from "@/lib/preferences";
import { filterOf, type FilterId } from "@/lib/filters";
import { readLink } from "@/lib/links";
import type { LocalNote } from "@/local/db";
import { deleteForGood, editNote, moveToBin, restore, searchLocal } from "@/local/notes";
import { notesWithTopics } from "@/local/topics";
import { TopicDot } from "./brand";
import { Capture } from "./capture";
import { Confirm } from "./confirm";
import { BlankNotes, Loader } from "./loader";
import { MarbleTray, type MarbleTrayHandle, type Zone } from "./marble-tray";
import { FilterBar } from "./filter-bar";
import { useMeaning } from "./meaning";
import { NoteImage } from "./note-image";
import { dropNote, tiltOf, usePinMoves } from "./pins";
import { useRelated } from "./related";
import { ReminderDialog } from "./reminder-dialog";
import { ShareTopic } from "./share";
import { GlassMarble } from "./site/glass-marble";
import { glowOf, Tile } from "./site-logo";
import { useStore } from "./store";
import { Toast, useToast } from "./toast";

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
  const [filter, setFilter] = useState<FilterId>("all");
  const [sharing, setSharing] = useState(false);
  const toast = useToast();
  const setSaid = toast.show;
  const [reminding, setReminding] = useState<LocalNote | null>(null);
  const [deleting, setDeleting] = useState<LocalNote | null>(null);
  const all = useLiveQuery(() => notesWithTopics(db), [db]);
  const me = useLiveQuery(async () => (await db.me.get("me"))?.name ?? "", [db]) ?? "";
  const related = useRelated(focused);
  const { ids: meaning, looking } = useMeaning(inBin ? "" : query);

  const { notes, shown, bag, bags, topics, matching, similar } = useMemo(() => {
    const here0 = (all ?? []).filter((n) => Boolean(n.deleted_at) === inBin);
    const matching = searchLocal(here0, query);
    const found = matching.filter(filterOf(filter)?.test ?? (() => true));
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
      matching,
      similar: meaning.filter((id) => !matching.some((n) => n.id === id)).flatMap((id) => here0.find((n) => n.id === id) ?? []).filter(filterOf(filter)?.test ?? (() => true)),
      topics: [...names].sort(([a], [b]) => a.localeCompare(b)),
    };
  }, [all, inBin, query, topic, filter, meaning, bagId, now]);

  const choose = useCallback((id: FilterId) => { setFilter(id); setBagId(null); }, []);
  const pin = (n: LocalNote) => {
    void editNote(db, n.id, { is_pinned: !n.is_pinned });
    setSaid(`${n.is_pinned ? "Unpinned" : "Pinned"} ${nameOf(n)}`);
  };
  const wall = usePinMoves(`${view} ${notes.map((n) => n.id).join()}`);
  const bin = (n: LocalNote) => {
    dropNote(n.id);
    void moveToBin(db, n.id);
    setSaid(`Moved ${nameOf(n)} to the bin`, () => void restore(db, n.id));
  };
  const topicId = useLiveQuery(async () => (topic ? (await db.topics.toArray()).find((t) => t.name === topic)?.id : undefined), [db, topic]);
  const open = (id: string) => (id.startsWith("bag:") ? setBagId(id) : router.push(`${base}/note?id=${id}`));

  const actionsFor = (n: LocalNote): Action[] => {
    const name = nameOf(n);
    if (inBin) return [
      { tone: "good", tip: "Restore", label: `Restore ${name}`, icon: RotateCcw, run: () => { void restore(db, n.id); setSaid(`Restored ${name}`); } },
      { tone: "bin", tip: "Delete for good", label: `Delete ${name} for good`, icon: Trash2, run: () => setDeleting(n) },
    ];
    return [
      { tone: "pin", tip: n.is_pinned ? "Unpin" : "Pin", label: `${n.is_pinned ? "Unpin" : "Pin"} ${name}`, icon: n.is_pinned ? PinOff : Pin, tour: "pin", run: () => pin(n) },
      { tone: "time", tip: "Remind me", label: `${n.marks?.dueAt ? "Change the reminder for" : "Set a reminder for"} ${name}`, icon: AlarmClock, tour: "remind", run: () => setReminding(n) },
      { tone: "private", tip: n.is_private ? "Not private" : "Private", label: `Make ${name} ${n.is_private ? "not private" : "private"}`, icon: n.is_private ? LockOpen : Lock, run: () => void editNote(db, n.id, { is_private: !n.is_private }) },
      { tone: "bin", tip: "Bin", label: `Move ${name} to the bin`, icon: Trash2, run: () => bin(n) },
    ];
  };

  return (
    <div className="@container mx-auto flex w-full max-w-7xl flex-col gap-5">
      {inBin ? <h1 className="screen-title">Bin</h1> : base === "/demo" ? <h1 className="text-5xl">Tray</h1> : (
        <header>
          <h1 className="screen-title">{greeting(now, me)}</h1>
          {all && <p className="mt-1 text-quiet">{weekLine(all.filter((n) => !n.deleted_at).length, all.filter((n) => !n.deleted_at && Date.parse(n.created_at) >= weekBounds(now)[0]!).length)}</p>}
        </header>
      )}
      <div className={`grid grid-cols-1 gap-4 ${inBin ? "" : "@4xl:grid-cols-[2fr_3fr]"}`}>
      {!inBin && <Capture onSaved={setSaid} />}
      {shown.length > 0 && (
        <MarbleTray ref={picture} marbles={shown} focused={focused} related={related} onOpen={open} className={`rounded-panel ${shown.length > 12 ? "h-56 md:h-64" : "h-44 md:h-52"}`}
          {...(inBin ? {} : { onZone: (id: string, zone: Zone) => {
            const n = notes.find((o) => o.id === id);
            if (!n) return;
            if (zone === "bin") bin(n);
            else if (zone === "clock") setReminding(n);
            else if (!n.is_pinned) pin(n);
          } })} />
      )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-3">
        <div className="relative min-w-[min(12rem,100%)] flex-1">
          <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-quiet" />
          <input type="search" aria-label="Search notes" placeholder="Search notes" value={query} onChange={(e) => { setQuery(e.target.value); setBagId(null); }} className="field pl-9!" />
        </div>
        <div className="switch" style={{ "--at": view === "list" ? 0 : 1 } as CSSProperties}>
        <button className="icon-btn" data-tip="List" aria-pressed={view === "list"} aria-label="Show as a list" onClick={() => setView("list")}><List size={18} strokeWidth={1.75} aria-hidden /></button>
        <button className="icon-btn" data-tip="Board" aria-pressed={view === "grid"} aria-label="Show as a grid" onClick={() => setView("grid")}><LayoutGrid size={18} strokeWidth={1.75} aria-hidden /></button>
        </div>
        <button className="btn" onClick={() => { setInBin(!inBin); setBagId(null); setTopic(null); }}>{inBin ? "Back to the tray" : "Open the bin"}</button>
      </div>
      {all && <FilterBar notes={matching} every={all} chosen={filter} onChoose={choose} />}
      {topics.length > 0 && (
        <ul aria-label="Topics" className="-mx-1 flex flex-wrap gap-1">
          <li><button className="chip" aria-pressed={topic === null} onClick={() => { setTopic(null); setBagId(null); }}>All</button></li>
          {topics.map(([name, { colour, count }]) => (
            <li key={name}><button className="chip" style={{ "--tile": glass[colour] } as CSSProperties} aria-pressed={topic === name} onClick={() => { setTopic(topic === name ? null : name); setBagId(null); }}>
              <TopicDot colour={colour} />{name}<span className="tabular-nums opacity-80">{count}</span>
            </button></li>
          ))}
        </ul>
      )}
      {topic && base === "/app" && !inBin && <button className="btn self-start" onClick={() => setSharing(true)}><Share2 size={16} aria-hidden />Share {topic}</button>}
      {bag && (
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl">{bagName(bag)}</h2>
          <button className="btn" onClick={() => setBagId(null)}>Show all notes</button>
        </div>
      )}
      {bags.length > 0 && (
        <ul aria-label="Bags" className="flex flex-wrap gap-2">
          {bags.map((b) => <li key={b.id}><button className="btn" onClick={() => setBagId(b.id)}>{bagName(b)}</button></li>)}
        </ul>
      )}
      {!all && <BlankNotes />}
      {all && notes.length === 0 && looking && <div className="flex justify-center py-10"><Loader>Looking for notes that mean the same…</Loader></div>}
      {all && notes.length === 0 && similar.length === 0 && !looking && (
        <div className="empty"><span><GlassMarble look={inBin ? "leaving" : "leaf"} sizes="88px" /></span><p className="max-w-sm">
          {query ? "No notes match. Try fewer words." : filter !== "all" ? `Nothing under ${filterOf(filter)?.name} yet.` : inBin ? "The bin is empty." : "Your tray is empty, for now. Write one line above: a plan, a link, something someone said."}
        </p></div>
      )}
      {notes.length > 0 && <ul ref={wall} aria-label={inBin ? "Notes in the bin" : "Notes"} className={view === "grid" ? board : "panel divide-y divide-line"}>
        {notes.map((n, i) => <NoteItem key={n.id} at={i} note={n} href={`${base}/note?id=${n.id}`} grid={view === "grid"} now={now} onFocus={setFocused} actions={actionsFor(n)} />)}
      </ul>}
      {similar.length > 0 && (
        <section aria-labelledby="similar">
          <h2 id="similar" className="mb-3 text-xl">Close in meaning</h2>
          <ul aria-label="Close in meaning" className={view === "grid" ? board : "panel divide-y divide-line"}>
            {similar.map((n, i) => <NoteItem key={n.id} at={i} note={n} href={`${base}/note?id=${n.id}`} grid={view === "grid"} now={now} onFocus={setFocused} actions={actionsFor(n)} />)}
          </ul>
        </section>
      )}
      {sharing && topicId && topic && <ShareTopic topicId={topicId} name={topic} onClose={() => setSharing(false)} />}
      {reminding && <ReminderDialog note={reminding} onClose={() => setReminding(null)} onSaved={setSaid} />}
      <Toast {...toast} />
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

interface Action { tone: "good" | "pin" | "time" | "private" | "bin"; tip: string; label: string; icon: LucideIcon; tour?: string; run: () => void }
interface ItemProps { at: number; note: LocalNote; href: string; grid: boolean; now: number; onFocus: (id: string | null) => void; actions: Action[] }
const board = "board grid grid-cols-1 gap-x-4 gap-y-7 @xl:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-4";
const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

function NoteItem({ at, note: n, href, grid, now, onFocus, actions }: ItemProps) {
  const link = n.url ? readLink(n.url) : null;
  const facts = [...wordsFor(n, now), ...(n.site_name && !grid ? [n.site_name] : [])];
  const text = n.summary || n.body_text;
  const title = <Link href={href} data-tour="open" className={`font-semibold wrap-anywhere hover:underline ${grid ? "" : "md:truncate"}`}>{nameOf(n)}</Link>;
  const buttons = (
    <div className="flex flex-wrap">
      {actions.map(({ tone, tip, label, icon: Icon, tour, run }) => (
        <button key={label} className="icon-btn" data-tone={tone} data-tour={tour} data-tip={tip} aria-label={label} onClick={run}><Icon size={16} strokeWidth={1.75} aria-hidden /></button>
      ))}
    </div>
  );
  const meta = (
    <p className="flex min-w-0 items-center gap-2 text-[0.8125rem] text-quiet">
      <TopicDot colour={n.marks?.topic?.colour} />
      <span>{facts.length ? facts.join(" · ") : day.format(new Date(n.updated_at))}</span>
    </p>
  );
  const colour = n.marks?.topic && glass[n.marks.topic.colour];
  const focus = { onFocus: () => onFocus(n.id), onBlur: () => onFocus(null) };
  if (!grid) {
    return (
      <li {...focus} className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 py-2 pr-2 pl-4 hover:bg-surface md:flex-nowrap">
        {link && <Tile colour={link.site.colour} site={link.site} />}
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
    <li {...focus} data-note={n.id} className="paper" style={{ "--tilt": `${tiltOf(n.id)}deg`, "--i": Math.min(at, 9), ...(colour ? { "--dot": colour } : {}) } as CSSProperties}>
      <span aria-hidden className={`pin ${n.is_pinned ? "pin-first" : ""}`} style={{ "--glass": colour ?? "#8a9691" } as CSSProperties} />
      {n.kind === "image" && <NoteImage noteId={n.id} alt="" className="max-h-48 w-full rounded-t-[3px] object-cover" />}
      {link && (
        <div className="cover" style={{ "--dot": glowOf(link.site.colour) } as CSSProperties}>
          <Tile colour={link.site.colour} site={link.site} /><span className="min-w-0 truncate font-semibold">{link.site.letters && n.site_name ? n.site_name : link.site.name}</span><span className="ml-auto min-w-0 truncate text-quiet">{link.detail || link.what}</span>
        </div>
      )}
      <div className={`flex flex-1 flex-col px-4 pt-6 ${n.url ? "" : "paper-words"}`}>
        {title}
        {text && <p className="line-clamp-4 text-[0.9375rem] leading-6 wrap-anywhere text-quiet">{text}</p>}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 py-1.5 pr-1.5 pl-4">{meta}<div className="ml-auto">{buttons}</div></div>
    </li>
  );
}
