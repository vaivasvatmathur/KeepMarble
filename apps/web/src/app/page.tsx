import { Search } from "lucide-react";
import type { Metadata } from "next";
import { getImageProps } from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { TopicDot } from "@/components/brand";
import { Footer } from "@/components/footer";
import { GlassMarble, type Look } from "@/components/site/glass-marble";
import { Story } from "@/components/site/story";
import { LinkReader, TimeReader, type SampleLink } from "@/components/site/try-it";
import { ReadingWords, RisingWords } from "@/components/site/words";
import { SiteHeader } from "@/components/site-header";
import { Tile } from "@/components/site-logo";
import { Week } from "@/components/week";
import { HeroTray } from "@/demo/hero-tray";
import { preparedAnswers } from "@/demo/sample";
import { kindColour } from "@/lib/filters";
import { readLink } from "@/lib/links";
import { sources, type Source } from "@/lib/source";
// Imported, so a new picture gets a new address and no cache can show the old one.
import trayDark from "../../public/shots/tray-dark.jpg";
import trayLight from "../../public/shots/tray-light.jpg";

export const metadata: Metadata = {
  title: { absolute: "Keepmarble: keep every thought, lose no marbles" },
  description: "Save notes, links, videos, posts and pictures in one place. Ask a question and get an answer from what you saved. Free, private and works offline.",
};

// Only what works today. The brief is added when it does.
const kept: [Source, string][] = [
  ["note", "A thought, half a plan, a name you’ll need on Friday."], ["article", "Paste an address. We fetch the title and a summary."],
  ["video", "YouTube and Vimeo, with the title and who made it."], ["post", "A post from X with its words, or from Reddit with its title."],
  ["picture", "Made smaller, and the hidden location is removed."], ["checklist", "Tick things off on any device."],
];
const links = [
  "https://www.youtube.com/watch?v=aqz-KE-bpKQ", "https://github.com/vercel/next.js", "https://en.wikipedia.org/wiki/Marble_(toy)", "https://www.reddit.com/r/Breadit/",
  "https://open.spotify.com/album/1weenld61qoidwYuZ1GESA", "https://docs.google.com/document/d/example/edit", "https://www.instagram.com/natgeo/", "https://www.google.com/maps/place/Jaipur",
].map((url): SampleLink => ({ url, facts: readLink(url)! }));
const chapters = [
  ["It starts as half a sentence.", "A name, a link, something someone said. Write it down in the words you have. There is no form and no folder to choose."],
  ["Then it becomes a marble.", "Every note is also a glass marble on your shelf. You recognise a colour and a place faster than a line in a list, and the list is always there too."],
  ["It finds its place.", "Notes that clearly fit one of your topics take its colour by themselves. Here amber is for ideas. The unsure ones wait for you."],
  ["Ask, and it rolls forward.", "Use your own words, weeks later. The notes behind the answer come to the front, and each one is numbered so you can check it."],
] as const;
const shelf: [Look, number][] = [["leaf", -38], ["cobalt", -21], ["cherry", 21], ["plum", 38]];
const questions = [
  ["Do I have to organise anything?", "No. Choose a few topics and notes that clearly fit sort themselves by meaning. The rest stay without a topic until you place them, and each one you place makes the sorting better. Search and Ask find everything either way."],
  ["Where do the answers come from?", "Only from your own notes, with a link to each one that was used. If your notes don’t cover it, Keepmarble says so and offers a web search, which is shown separately."],
  ["What does the AI see?", "The few passages that match your question, and never a private note. With AI switched off or busy, you still get the matching passages."],
  ["Why marbles?", "You recognise a shelf of coloured glass faster than a list of titles. Every marble is also a normal note in a normal list, so you can ignore them."],
] as const;
const sampleDays: ("cobalt" | "tangerine" | "leaf" | "plum" | "cherry" | "amber" | null)[][] = [["leaf"], ["cobalt", "cobalt", "amber"], [], ["tangerine", "plum"], ["cherry"], ["leaf", "tangerine", "plum", "amber"], ["cobalt", "tangerine"]];
const monday = Date.UTC(2027, 0, 4, 12);


const sizes = "(min-width: 1200px) 1120px, (min-width: 640px) 100vw, 170vw";
function Shot() {
  const common = { alt: "The sample tray: a shelf of glass marbles above a grid of notes, with a question answered beside it.", width: 1440, height: 900, sizes, quality: 85 };
  const { props: { srcSet: dark } } = getImageProps({ ...common, src: trayDark });
  const { props: light } = getImageProps({ ...common, src: trayLight });
  return (
    <picture>
      <source media="(prefers-color-scheme: dark)" srcSet={dark} sizes={sizes} />
      {/* On a phone the picture keeps a readable size and shows the side with the answer. */}
      <img {...light} alt={common.alt} className="comes-forward w-full rounded-3xl border border-line object-cover object-right-top shadow-(--lift) max-sm:aspect-[4/5] sm:h-auto" />
    </picture>
  );
}
const Title = ({ children }: { children: ReactNode }) => <h2 className="text-[clamp(2.5rem,5.4vw,4.25rem)] leading-[1.03]">{children}</h2>;
const Lead = ({ children }: { children: ReactNode }) => <p className="mt-5 max-w-xl text-lg text-quiet">{children}</p>;

/** What the words beside it say, drawn. Hidden from screen readers, because it adds nothing to them. */
const Scene = () => (
  <div aria-hidden className="scene">
    <span className="scene-light" />
    {shelf.map(([look, x]) => <span key={look} className="scene-other" style={{ "--x": x } as CSSProperties}><GlassMarble look={look} /></span>)}
    <p className="scene-note">Asha’s birthday is 14 March. She’s painting again!</p>
    <span className="scene-ball"><GlassMarble look="amber" sizes="320px" /></span>
    <p className="scene-words scene-topic"><TopicDot colour="amber" />Ideas</p>
    <p className="scene-words scene-question">What could I give Asha?</p>
    <p className="scene-words scene-answer">Watercolour paper, because she is painting again. Her birthday is 14 March. <span className="cite bg-[#1a2320]/10!">1</span></p>
  </div>
);

export default function Home() {
  const sample = preparedAnswers[1]!;
  return (
    <>
      <SiteHeader />
      <main>
        <section id="top" className="stage relative flex min-h-[max(40rem,min(56rem,100svh))] flex-col">
          <HeroTray className="absolute inset-0" />
          <div className="leaving-slowly site-wide pointer-events-none relative flex flex-1 flex-col pt-28 pb-60 md:pt-36">
            <h1 className="text-[clamp(3.25rem,9.4vw,8rem)] leading-[0.96] tracking-[-0.025em]">
              <RisingWords lines={["Keep every thought.", "Lose no marbles."]} />
            </h1>
            <div className="mt-8 grid grid-cols-1 items-start gap-x-16 gap-y-7 md:mt-10 lg:grid-cols-[5fr_6fr]">
              <p className="max-w-lg text-lg text-stage-quiet">Save the things you’d hate to forget. Later, just ask, and get the answer from your own notes.</p>
              <div className="pointer-events-auto">
                <form action="/demo" className="flex w-full gap-2 rounded-2xl bg-white p-1.5">
                  <label htmlFor="q" className="sr-only">Ask the sample notes</label>
                  <span className="flex min-w-0 flex-1 items-center gap-2 pl-3 text-[#111614]"><Search size={18} aria-hidden className="flex-none" />
                    <input id="q" name="q" required maxLength={300} autoComplete="off" defaultValue={sample.question} className="min-h-11 w-full min-w-0 bg-transparent outline-offset-4 outline-[#3a5cd6]" /></span>
                  <button className="btn btn-primary min-h-11 px-6">Ask</button>
                </form>
                <p className="mt-4 text-sm text-stage-quiet">These are sample notes. <Link href="/app" className="font-medium text-[#edf1ef] underline underline-offset-4">Start your own, free</Link></p>
              </div>
            </div>
          </div>
        </section>

        <section className="site-wide pb-16 md:pb-28">
          <div className="max-w-4xl pt-20 pb-12 md:pt-36 md:pb-16">
            <Title>The life of one small thought</Title>
          </div>
          <Story scene={<Scene />}>
            <ol className="chapters">
              <li aria-hidden className="rail"><span className="block"><GlassMarble look="amber" sizes="24px" /></span></li>
              {chapters.map(([name, text]) => (
                <li key={name} data-chapter className="chapter"><h3 className="display text-4xl md:text-5xl">{name}</h3><p className="mt-4 max-w-md text-lg text-quiet">{text}</p></li>
              ))}
            </ol>
          </Story>
        </section>

        <section className="border-y border-line bg-raised">
          <div className="site-wide py-20 md:py-36">
            <div className="max-w-4xl">
              <Title>Paste a link. Say a time. It understands both.</Title>
              <Lead>These two boxes are the real thing, not a picture. Try your own.</Lead>
            </div>
            <div className="mt-12 grid grid-cols-1 gap-4 md:mt-16 lg:grid-cols-[7fr_5fr]">
              <div className="slab settles bg-surface"><LinkReader samples={links} /></div>
              <div className="slab settles bg-surface" style={{ "--drop": 1.8 } as CSSProperties}><TimeReader /></div>
            </div>
            <ul aria-label="What you can keep" className="mt-14 grid grid-cols-1 gap-x-10 border-t border-line sm:grid-cols-2 lg:grid-cols-3">
              {kept.map(([k, text]) => (
                <li key={k} className="flex gap-4 border-b border-line py-6"><Tile colour={kindColour[k]} icon={sources[k].icon} size="2.25rem" /><div><h3 className="font-semibold">{sources[k].many}</h3><p className="mt-0.5 text-quiet">{text}</p></div></li>
              ))}
            </ul>
          </div>
        </section>

        <section className="site-wide overflow-clip py-20 md:py-36">
          <div className="grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[5fr_7fr]">
            <div>
              <Title>Ask, and see where the answer came from.</Title>
              <Lead>Every answer points to the notes behind it. It never fills a gap with a guess.</Lead>
            </div>
            <figure className="self-end">
              <p className="text-lg text-quiet">{sample.question}</p>
              <blockquote className="reading-box mt-4 text-2xl leading-snug font-medium md:text-[2.125rem] md:leading-[1.32]"><ReadingWords text={sample.answer} /></blockquote>
              <figcaption className="mt-5 text-sm text-quiet">A sample answer we wrote for the demo. <Link href={`/demo?q=${encodeURIComponent(sample.question)}`} className="font-medium text-text underline underline-offset-4">Open its source notes</Link></figcaption>
            </figure>
          </div>
          <div className="mt-16 md:mt-24"><Shot /></div>
        </section>

        <section className="border-t border-line bg-raised">
          <div className="site-wide py-20 md:py-36">
            <div className="max-w-4xl">
              <Title>What you save comes back to you.</Title>
              <Lead>Most saved things are never seen again. Today brings one old note back each day, asks you one small question, and shows your week. There are no streaks to break.</Lead>
            </div>
            <div className="mt-12 grid grid-cols-1 gap-4 md:mt-16 lg:grid-cols-[7fr_5fr]">
              <figure className="slab gap-6 bg-surface">
                <figcaption><p className="display text-3xl">Your week</p><p className="mt-1 text-quiet">A sample week. Each marble is something kept.</p></figcaption>
                <div className="week-scroll"><Week days={sampleDays.map((colours, i) => ({ at: monday + i * 86_400_000, colours }))} /></div>
              </figure>
              <figure className="slab min-h-80 bg-surface">
                <figcaption className="display text-3xl">Worth another look</figcaption>
                <p className="mt-5 flex items-center gap-2 text-sm text-quiet"><TopicDot colour="amber" />Last touched 3 months ago</p>
                <p className="mt-2 text-xl font-semibold">Turn the shed into a studio</p>
                <p className="mt-2 max-w-[17rem] text-quiet">Measure the window first. Needs a heater and one good lamp.</p>
                <p className="mt-auto max-w-[13rem] pt-8 text-sm text-quiet">A sample note. You choose: still useful, or let it go.</p>
                <GlassMarble look="amber" sizes="220px" className="rolls -right-10 -bottom-12 w-44! md:w-52!" />
              </figure>
            </div>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="site-wide py-20 md:py-36">
            <div className="max-w-4xl"><Title>What you can count on</Title></div>
            <div className="mt-12 grid grid-cols-1 gap-4 md:mt-16 md:grid-cols-6">
              <div className="slab slab-dark min-h-88 md:col-span-4">
                <h3 className="display max-w-md text-4xl md:text-5xl">Private means private</h3>
                <p className="mt-4 max-w-sm text-lg text-stage-quiet">Mark a note private and its marble clouds over. It never goes to an AI service, a web search or a shared link.</p>
                <GlassMarble look="private" sizes="300px" className="rolls -right-8 -bottom-14 w-52! md:w-72!" />
              </div>
              <Pledge name="Works with no signal" className="md:col-span-2" shown={[["Offline. Changes are kept on this device.", "#d6a03c"], ["All changes saved", "#2b9a6a"]]}>Save, edit and search on a plane. Everything syncs when you land. If two edits clash, both are kept.</Pledge>
              <div className="slab min-h-72 md:col-span-3">
                <h3 className="display text-3xl">Notes that let go</h3>
                <p className="mt-3 max-w-xs text-quiet">Give a note an end date and it leaves by itself. You get a day’s warning, and one tap keeps it.</p>
                <GlassMarble look="leaving" sizes="180px" className="rolls -right-6 -bottom-10 w-36! md:w-44!" />
              </div>
              <Pledge name="Yours to take" className="md:col-span-3">Save every note as Markdown or JSON whenever you like. Delete your account in two clicks. And it is free: there are no plans, no ads and no trackers.</Pledge>
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-raised">
          <div className="site-wide grid grid-cols-1 gap-x-16 gap-y-10 py-20 md:py-36 lg:grid-cols-[5fr_7fr]">
            <div className="lg:sticky lg:top-28 lg:self-start"><Title>Questions people ask first</Title></div>
            <div className="divide-y divide-line border-y border-line">
              {questions.map(([q, a]) => (
                <details key={q} className="fold"><summary className="flex min-h-20 cursor-pointer list-none items-center justify-between gap-6 py-4 text-xl font-medium [&::-webkit-details-marker]:hidden">{q}<span className="fold-mark"><GlassMarble look="leaf" sizes="28px" /></span></summary><p className="max-w-prose pb-7 text-lg text-quiet">{a}</p></details>
              ))}
            </div>
          </div>
        </section>

        <section className="stage relative">
          <div className="site-wide relative flex flex-col items-start gap-10 pt-24 pb-72 md:pt-36 md:pb-80">
            <h2 className="max-w-4xl text-[clamp(3rem,8.4vw,7rem)] leading-[0.98]">What’s on your mind right now?</h2>
            <Link href="/app" className="btn on-stage-primary min-h-13 rounded-full px-8 text-base">Save your first thought</Link>
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-3.5 flex items-end justify-end gap-1 pr-[4vw]">
            {ending.map(([look, width, from, turn]) => <span key={look} className="rolls block flex-none" style={{ width, "--from": from, "--turn": turn } as CSSProperties}><GlassMarble look={look} sizes="260px" /></span>)}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
const ending = [["cobalt", "clamp(3.5rem, 9vw, 7rem)", "-340%", "-560deg"], ["tangerine", "clamp(8rem, 19vw, 15rem)", "70%", "90deg"], ["leaf", "clamp(5rem, 12vw, 9.5rem)", "150%", "200deg"]] as const;
/** `shown` are the lines the app itself shows at that moment. */
const Pledge = ({ name, className, shown, children }: { name: string; className: string; shown?: [string, string][]; children: ReactNode }) => (
  <div className={`slab ${className}`}><h3 className="display text-3xl">{name}</h3><p className="mt-3 max-w-sm text-quiet">{children}</p>
    {shown && <ul aria-label="What the app says" className="mt-auto flex flex-col gap-3 pt-8 text-sm">{shown.map(([text, dot]) => <li key={text} className="flex items-center gap-2.5 border-t border-line pt-3"><span aria-hidden className="dot" style={{ background: dot }} />{text}</li>)}</ul>}
  </div>
);
