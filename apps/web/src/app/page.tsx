import { getImageProps } from "next/image";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { HeroTray } from "@/demo/hero-tray";
import { preparedAnswers } from "@/demo/sample";

// Only what works today. Reminders, the widget and the brief are added when they do.
const facts = [
  ["Works offline", "Save, edit and search with no connection. Notes sync when you are back. If two edits clash, both are kept."],
  ["Private means private", "A note marked private never goes to an AI service, a web search or a shared link."],
  ["Free", "No plans, no ads and no trackers."],
] as const;
const meanings = [
  ["Colour", "its topic"], ["Bigger", "pinned"], ["Glowing", "due today"], ["Clouding over", "soon to be deleted"], ["Frosted", "private"],
] as const;

function Shot() {
  const common = { alt: "The sample tray: a shelf of glass marbles above a grid of notes, with a question answered beside it.", width: 1440, height: 900, sizes: "(min-width: 1200px) 1120px, 100vw", quality: 85 };
  const { props: { srcSet: dark } } = getImageProps({ ...common, src: "/shots/tray-dark.jpg" });
  const { props: light } = getImageProps({ ...common, src: "/shots/tray-light.jpg" });
  return (
    <picture>
      <source media="(prefers-color-scheme: dark)" srcSet={dark} sizes={common.sizes} />
      <img {...light} alt={common.alt} className="h-auto w-full rounded-panel border border-line shadow-(--lift)" />
    </picture>
  );
}

export default function Home() {
  const sample = preparedAnswers[1]!;
  return (
    <>
      <main>
        <section className="stage relative flex min-h-[min(46rem,100dvh)] flex-col">
          <HeroTray className="absolute inset-0" />
          <div className="pointer-events-none relative mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-64 md:px-8">
            <header className="flex h-20 items-center justify-between">
              <Brand />
              <Link href="/app" className="btn on-stage pointer-events-auto">Sign in</Link>
            </header>
            <h1 className="mt-10 max-w-4xl text-[clamp(2.5rem,7vw,5rem)] leading-[1.02] font-medium tracking-[-0.035em] md:mt-16">
              Keep every thought. Lose no marbles.
            </h1>
            <p className="mt-6 max-w-md text-lg text-stage-quiet">Save notes, links, pictures and checklists. Find them again by asking.</p>
            <p className="mt-8"><Link href="/demo" className="btn on-stage-primary pointer-events-auto min-h-12 px-5 text-base">Try it, no account needed</Link></p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-28">
          <div className="grid grid-cols-1 gap-x-16 gap-y-8 md:grid-cols-2">
            <h2 className="text-3xl tracking-[-0.025em] md:text-4xl">Your notes at a glance, before you read a word.</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 self-end">
              {meanings.map(([look, meaning]) => <div key={look} className="contents"><dt className="font-semibold">{look}</dt><dd className="text-quiet">{meaning}</dd></div>)}
            </dl>
          </div>
          <div className="mt-12"><Shot /></div>
        </section>

        <section className="border-y border-line bg-raised">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-x-16 gap-y-10 px-5 py-20 md:grid-cols-[2fr_3fr] md:px-8 md:py-28">
            <div>
              <h2 className="text-3xl tracking-[-0.025em] md:text-4xl">Ask, and see where the answer came from.</h2>
              <p className="mt-4 text-quiet">Every answer points to the notes behind it. If your notes don’t cover it, Keepmarble says so.</p>
            </div>
            <figure>
              <p className="text-lg text-quiet">{sample.question}</p>
              <blockquote className="mt-3 text-xl leading-relaxed md:text-2xl md:leading-relaxed">{sample.answer}</blockquote>
              <figcaption className="mt-5 text-sm text-quiet">A sample answer we wrote for the demo. You can open its two source notes there.</figcaption>
            </figure>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-28">
          <h2 className="sr-only">What you can count on</h2>
          <dl className="grid grid-cols-1 gap-10 md:grid-cols-3">
            {facts.map(([name, text]) => (
              <div key={name}><dt className="text-lg font-semibold">{name}</dt><dd className="mt-2 text-quiet">{text}</dd></div>
            ))}
          </dl>
        </section>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 md:px-8">
          <Brand />
          <nav aria-label="Footer" className="flex gap-6 text-sm"><Link href="/demo" className="hover:underline">Demo</Link><Link href="/app" className="hover:underline">Sign in</Link></nav>
        </div>
      </footer>
    </>
  );
}
