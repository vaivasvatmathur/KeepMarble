import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/footer";
import { Parts } from "@/components/site/parts";
import { RisingWords } from "@/components/site/words";
import { SiteHeader } from "@/components/site-header";
import { env } from "@/env";
import widgetDark from "../../../public/shots/widget-dark.png";
import widgetLight from "../../../public/shots/widget-light.png";

export const metadata: Metadata = { title: "Desktop app", description: "Your pins and reminders on your desktop, even offline." };
const parts = [
  ["What it does", "A small window on your desktop shows your pinned notes, what is due today, or one topic. It rings your reminders and takes new notes, with or without a connection."],
  ["Connecting it", "In Settings on the website, choose Connect a computer. Type the code in the desktop app, then say yes on the website. The code lasts five minutes. You can disconnect a computer at any time."],
  ["What stays on your computer", "A copy of your pinned notes, the notes with a reminder in the next 30 days, and one topic if you choose it. Private notes stay covered until you press them, but the copy itself is not encrypted, so use it only on a computer account that is yours. Disconnecting removes the copy."],
  ["The warning when you install it", "The app is not signed with a paid certificate, so Windows and macOS do not know who made it and will say so. The warning is right to make you think. Install it only from our page, and check the file first. Where Smart App Control is on, Windows blocks the app completely. Please leave that protection on and use Keepmarble in your browser."],
  ["Checking the file", "The release page has a list named SHA256SUMS.txt. On Windows, run Get-FileHash followed by the file’s name in PowerShell. On a Mac, run shasum -a 256 followed by the file’s name. If the result is not the same as in the list, delete the file."],
  ["Closing and quitting", "Closing the Keepmarble window keeps the widget and its reminders. Quit in the tray stops everything on that computer."],
] as const;

export default function Page() {
  const release = env.NEXT_PUBLIC_DESKTOP_RELEASE;
  return (
    <>
      <SiteHeader at="/download" />
      <main>
        <div id="top" className="stage">
          <div className="site-wide grid grid-cols-1 items-center gap-x-16 gap-y-14 pt-32 pb-20 md:pt-44 md:pb-28 lg:grid-cols-[7fr_5fr]">
            <div>
              <h1 className="text-[clamp(2.75rem,6.4vw,5.5rem)] leading-[0.98] tracking-[-0.02em]"><RisingWords lines={["Keepmarble on your desktop"]} /></h1>
              <div className="mt-7 flex max-w-lg flex-col items-start gap-6 text-lg text-stage-quiet">
                {release
                  ? <><p>For Windows and macOS. Free, like everything here.</p><a href={release} className="btn on-stage-primary min-h-12 rounded-full px-7">Go to the installers and checksums</a></>
                  : <><p>The installers are not published yet. Until then, Keepmarble works in your browser, and you can install it from there.</p><Link href="/app" className="btn on-stage-primary min-h-12 rounded-full px-7">Open Keepmarble</Link></>}
              </div>
            </div>
            <figure className="widget-shot justify-self-center">
              <picture><source media="(prefers-color-scheme: light)" srcSet={widgetLight.src} /><img src={widgetDark.src} width={330} height={400} alt="The widget: pinned notes with their marbles, a reminder to answer, and a box for a new thought." className="h-auto w-full" /></picture>
              <figcaption className="mt-5 text-center text-sm text-stage-quiet">The widget, with sample notes</figcaption>
            </figure>
          </div>
        </div>
        <div className="site-wide py-16 md:py-28"><Parts parts={parts} /></div>
      </main>
      <Footer />
    </>
  );
}
