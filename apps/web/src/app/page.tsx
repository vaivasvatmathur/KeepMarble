import { ArrowRight, Search, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { getImageProps } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Brand, TopicDot } from "@/components/brand";
import { Week } from "@/components/week";
import { HeroTray } from "@/demo/hero-tray";
import { preparedAnswers } from "@/demo/sample";
import { sources, type Source } from "@/lib/source";

export const metadata: Metadata = {
  title: { absolute: "Keepmarble: keep every thought, lose no marbles" },
  description: "Save notes, links, videos, posts and pictures in one place. Ask a question and get an answer from what you saved. Free, private and works offline.",
};

// Only what works today. The widget and the brief are added when they do.
const kept: [Source, string][] = [
  ["note", "A thought, half a plan, a name you’ll need on Friday."], ["article", "Paste an address. We fetch the title and a summary."],
  ["video", "YouTube and Vimeo, with the title and who made it."], ["post", "A post from X with its words, or from Reddit with its title."],
  ["picture", "Made smaller, and the hidden location is removed."], ["checklist", "Tick things off on any device."],
];
const promises = [
  ["Works with no signal", "Save, edit and search on a plane. Everything syncs when you land. If two edits clash, both are kept."],
  ["Private means private", "Mark a note private and it never goes to an AI service, a web search or a shared link."],
  ["Free", "No plans, no ads, no trackers."],
  ["Back on time", "“Friday at 5”, or “every weekday at 8:30”. Set a reminder in your own words, even offline, and see the exact time before you save it."],
  ["Notes that let go", "Give a note an end date and it leaves by itself. You get a day’s warning, and one tap keeps it."],
  ["Yours to take", "Save every note as Markdown or JSON whenever you like. Delete your account in two clicks."],
] as const;
const questions = [
  ["Do I have to organise anything?", "No. Choose a few topics and notes that clearly fit sort themselves by meaning. The rest stay without a topic until you place them, and each one you place makes the sorting better. Search and Ask find everything either way."],
  ["Where do the answers come from?", "Only from your own notes, with a link to each one that was used. If your notes don’t cover it, Keepmarble says so and offers a web search, which is shown separately."],
  ["What does the AI see?", "The few passages that match your question, and never a private note. With AI switched off or busy, you still get the matching passages."],
  ["Why marbles?", "You recognise a shelf of coloured glass faster than a list of titles. Every marble is also a normal note in a normal list, so you can ignore them."],
] as const;
const sampleDays: ("cobalt" | "tangerine" | "leaf" | "plum" | "cherry" | "amber" | null)[][] = [["leaf"], ["cobalt", "cobalt", "amber"], [], ["tangerine", "plum"], ["cherry"], ["leaf", "tangerine", "plum", "amber"], ["cobalt", "tangerine"]];
const monday = Date.UTC(2027, 0, 4, 12);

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
const Kind = ({ icon: Icon, name, text }: { icon: LucideIcon; name: string; text: string }) => (
  <li className="flex gap-4 border-t border-line py-5"><Icon size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 flex-none" /><div><h3 className="font-semibold">{name}</h3><p className="mt-0.5 text-quiet">{text}</p></div></li>
);
const Title = ({ children }: { children: ReactNode }) => <h2 className="text-3xl tracking-[-0.03em] md:text-[2.75rem] md:leading-[1.08]">{children}</h2>;

export default function Home() {
  const sample = preparedAnswers[1]!;
  return (
    <>
      <main>
        <section className="stage relative flex min-h-[min(50rem,100dvh)] flex-col">
          <HeroTray className="absolute inset-0" />
          <div className="pointer-events-none relative mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-60 md:px-8">
            <header className="flex h-20 items-center justify-between gap-4">
              <Brand />
              <nav aria-label="Main" className="pointer-events-auto flex items-center gap-2 text-sm font-medium">
                <Link href="/demo" className="hidden px-3 py-2 hover:underline sm:block">Demo</Link>
                <Link href="/privacy" className="hidden px-3 py-2 hover:underline sm:block">Privacy</Link>
                <Link href="/app" className="btn on-stage">Sign in</Link>
              </nav>
            </header>
            <h1 className="mt-8 max-w-4xl text-[clamp(2.75rem,7.5vw,5.5rem)] leading-[0.98] font-medium tracking-[-0.045em] md:mt-14">
              Keep every thought. Lose no marbles.
            </h1>
            <p className="mt-6 max-w-lg text-lg text-stage-quiet">Save the things you’d hate to forget. Later, just ask, and get the answer from your own notes.</p>
            <form action="/demo" className="pointer-events-auto mt-8 flex w-full max-w-xl gap-2 rounded-panel bg-white p-1.5">
              <label htmlFor="q" className="sr-only">Ask the sample notes</label>
              <span className="flex min-w-0 flex-1 items-center gap-2 pl-3 text-[#111614]"><Search size={18} aria-hidden className="flex-none" />
                <input id="q" name="q" required maxLength={300} autoComplete="off" defaultValue={sample.question} className="min-h-11 w-full min-w-0 bg-transparent outline-offset-4 outline-[#3a5cd6]" /></span>
              <button className="btn min-h-11 border-[#111614] bg-[#111614] px-5 text-white">Ask</button>
            </form>
            <p className="pointer-events-auto mt-4 text-sm text-stage-quiet">These are sample notes. <Link href="/app" className="font-medium text-[#edf1ef] underline underline-offset-4">Start your own, free</Link></p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-32">
          <div className="grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-[2fr_3fr]">
            <div className="lg:sticky lg:top-16 lg:self-start">
              <Title>One place for the things in your head and your forty open tabs.</Title>
              <p className="mt-5 max-w-md text-lg text-quiet">Paste it, type it or drop it in. There is no form to fill in and nothing to file.</p>
            </div>
            <ul className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
              {kept.map(([k, text]) => <Kind key={k} icon={sources[k].icon} name={sources[k].many} text={text} />)}
            </ul>
          </div>
        </section>

        <section className="border-y border-line bg-raised">
          <div className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-32">
            <div className="grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-2">
              <div>
                <Title>Ask, and see where the answer came from.</Title>
                <p className="mt-5 max-w-md text-lg text-quiet">Every answer points to the notes behind it. It never fills a gap with a guess.</p>
              </div>
              <figure className="self-end">
                <p className="text-lg text-quiet">{sample.question}</p>
                <blockquote className="mt-3 text-xl leading-relaxed md:text-2xl md:leading-relaxed">{sample.answer}</blockquote>
                <figcaption className="mt-4 text-sm text-quiet">A sample answer we wrote for the demo. You can open its source notes there.</figcaption>
              </figure>
            </div>
            <div className="mt-16"><Shot /></div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-32">
          <div className="max-w-2xl">
            <Title>What you save comes back to you.</Title>
            <p className="mt-5 text-lg text-quiet">Most saved things are never seen again. Today brings one old note back each day, asks you one small question, and shows your week. There are no streaks to break.</p>
          </div>
          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]">
            <figure className="panel flex flex-col gap-5 p-5 md:p-7">
              <figcaption><p className="text-lg font-semibold">Your week</p><p className="text-quiet">A sample week. Each marble is something kept.</p></figcaption>
              <Week days={sampleDays.map((colours, i) => ({ at: monday + i * 86_400_000, colours }))} />
            </figure>
            <figure className="panel flex flex-col p-5 md:p-7">
              <figcaption className="text-lg font-semibold">Worth another look</figcaption>
              <p className="mt-4 flex items-center gap-2 text-sm text-quiet"><TopicDot colour="amber" />Last touched 3 months ago</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight">Turn the shed into a studio</p>
              <p className="mt-2 text-quiet">Measure the window first. Needs a heater and one good lamp.</p>
              <p className="mt-auto pt-6 text-sm text-quiet">A sample note. You choose: still useful, or let it go.</p>
            </figure>
          </div>
        </section>

        <section className="border-y border-line bg-raised">
          <div className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-32">
            <Title>What you can count on</Title>
            <dl className="mt-12 grid grid-cols-1 gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {promises.map(([name, text]) => <div key={name}><dt className="text-lg font-semibold">{name}</dt><dd className="mt-2 text-quiet">{text}</dd></div>)}
            </dl>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl grid-cols-1 gap-x-16 gap-y-10 px-5 py-20 md:px-8 md:py-32 lg:grid-cols-[2fr_3fr]">
          <Title>Questions people ask first</Title>
          <div className="divide-y divide-line border-y border-line">
            {questions.map(([q, a]) => (
              <details key={q} className="group py-1"><summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-lg font-medium [&::-webkit-details-marker]:hidden">{q}<ArrowRight size={18} aria-hidden className="flex-none transition-transform group-open:rotate-90" /></summary><p className="max-w-prose pb-5 text-quiet">{a}</p></details>
            ))}
          </div>
        </section>

        <section className="stage">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-5 py-24 md:flex-row md:items-end md:justify-between md:px-8 md:py-32">
            <h2 className="max-w-2xl text-4xl leading-[1.02] font-medium tracking-[-0.04em] md:text-6xl">What’s on your mind right now?</h2>
            <Link href="/app" className="btn on-stage-primary min-h-13 px-7 text-base">Save your first thought</Link>
          </div>
        </section>
      </main>
      <footer>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 md:px-8">
          <Brand />
          <nav aria-label="Footer" className="flex gap-6 text-sm">
            <Link href="/demo" className="py-2 hover:underline">Demo</Link><Link href="/privacy" className="py-2 hover:underline">Privacy</Link><Link href="/app" className="py-2 hover:underline">Sign in</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
