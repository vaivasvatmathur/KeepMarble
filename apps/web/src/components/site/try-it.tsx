"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { LinkCard, Tile } from "@/components/site-logo";
import type { LinkFacts } from "@/lib/links";

export interface SampleLink { url: string; facts: LinkFacts }

/** The app's own link reader. It is fetched only when someone writes an address of their own. */
export function LinkReader({ samples }: { samples: readonly SampleLink[] }) {
  const [url, setUrl] = useState(samples[0]!.url);
  const [facts, setFacts] = useState<LinkFacts | null>(samples[0]!.facts);
  const wanted = useRef(url);
  const show = (s: SampleLink) => { wanted.current = s.url; setUrl(s.url); setFacts(s.facts); };
  async function read(text: string) {
    setUrl(text);
    wanted.current = text;
    const { readLink } = await import("@/lib/links");
    if (wanted.current === text) setFacts(readLink(text.trim()));
  }
  return (
    <div className="flex h-full flex-col">
      <label htmlFor="try-link" className="font-semibold">Paste any link</label>
      <input id="try-link" type="url" className="field mt-2" value={url} autoComplete="off" spellCheck={false} onFocus={(e) => e.target.select()} onChange={(e) => void read(e.target.value)} />
      <div role="status" className="mt-4 min-h-[4.25rem] [&_.link-card]:m-0">
        {facts ? <LinkCard key={url} link={facts} note={url} /> : <p className="py-5 text-quiet">{url.trim() ? "Keep going. A link starts with https://" : "Paste a link above, or choose one below."}</p>}
      </div>
      <ul aria-label="Links to try" className="mt-4 flex flex-wrap gap-2">
        {samples.map((s) => (
          <li key={s.url}><button type="button" className="chip border-line! bg-raised pl-1.5" style={{ "--tile": s.facts.site.colour } as CSSProperties} aria-pressed={url === s.url} onClick={() => show(s)}>
            <Tile colour={s.facts.site.colour} site={s.facts.site} size="1.375rem" />{s.facts.site.name}
          </button></li>
        ))}
      </ul>
      <p className="mt-auto pt-5 text-sm text-quiet">Read from the address alone, in your browser. Nothing is sent or opened.</p>
    </div>
  );
}

const ways = ["friday at 5pm", "every weekday at 8:30", "the 31st", "in two weeks"];
/** The app's own time reader. */
export function TimeReader() {
  const [words, setWords] = useState(ways[0]!);
  const [exact, setExact] = useState<string | null>("");
  const [near, setNear] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setNear(true); seen.disconnect(); } }, { rootMargin: "300px" });
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let live = true;
    void Promise.all([import("@/lib/when"), import("@/lib/time-words")]).then(async ([{ readWhen }, { plan }]) => {
      const now = Date.now(), found = words.trim() ? await readWhen(words, now) : null;
      if (live) setExact(found ? plan({ ...found, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, now).words : null);
    });
    return () => { live = false; };
  }, [words, near]);
  return (
    <div ref={box} className="flex h-full flex-col">
      <label htmlFor="try-time" className="font-semibold">Say when, your way</label>
      <input id="try-time" className="field mt-2" value={words} autoComplete="off" maxLength={80} onFocus={(e) => e.target.select()} onChange={(e) => setWords(e.target.value)} />
      <p role="status" className="display mt-5 min-h-[5.5rem] text-2xl leading-snug">
        {exact === null ? "That isn’t a time yet. Try “tomorrow at 8”." : <span key={exact} className="arriving">{exact}</span>}
      </p>
      <ul aria-label="Times to try" className="mt-4 flex flex-wrap gap-2">
        {ways.map((w) => <li key={w}><button type="button" className="chip border-line! bg-raised" aria-pressed={words === w} onClick={() => setWords(w)}>{w}</button></li>)}
      </ul>
      <p className="mt-auto pt-5 text-sm text-quiet">You always see the exact time before a reminder is saved.</p>
    </div>
  );
}
