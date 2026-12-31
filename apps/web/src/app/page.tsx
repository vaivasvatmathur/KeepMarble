import Link from "next/link";
import { HeroTray } from "@/demo/hero-tray";

// Only what works today. Reminders, the widget and the brief are added when they do.
const facts = [
  ["Every note is a marble", "Colour shows the topic. Pinned notes are bigger. A glowing marble is due today, and a clouding one is about to be deleted. The list beside it says the same in words."],
  ["It works offline", "Save, edit and search with no connection. Your notes sync when you are back, and if two edits clash, both are kept."],
  ["Private means private", "A note marked private never goes to an AI service, a web search or a shared link."],
  ["Free", "No plans, no ads and no trackers."],
] as const;

export default function Home() {
  return (
    <main>
      <div className="mx-auto max-w-6xl px-5 pt-8 md:px-8 md:pt-12">
        <p className="font-display text-lg font-semibold">Keepmarble</p>
        <h1 className="mt-8 max-w-3xl text-4xl leading-tight font-semibold text-balance md:text-6xl md:leading-[1.05]">
          Keep every thought. Lose no marbles.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-quiet">Save notes, links, pictures and checklists. Find them again by asking.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/demo" className="btn btn-primary">Try the sample tray</Link>
          <Link href="/app" className="btn">Sign in</Link>
        </div>
      </div>
      <div className="mt-2 border-b-4 border-line">
        <HeroTray />
      </div>
      <dl className="mx-auto grid max-w-6xl gap-x-12 gap-y-8 px-5 py-14 md:grid-cols-2 md:px-8">
        {facts.map(([name, text]) => (
          <div key={name} className="max-w-md">
            <dt className="font-display text-xl font-semibold">{name}</dt>
            <dd className="mt-2 text-quiet">{text}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
