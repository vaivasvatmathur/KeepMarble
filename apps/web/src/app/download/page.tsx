import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/footer";
import { SiteHeader } from "@/components/site-header";
import { env } from "@/env";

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
      <div id="top" className="mx-auto flex max-w-3xl flex-col gap-12 px-5 pt-28 pb-8 md:pb-10">
        <main>
          <h1 className="text-5xl md:text-6xl">Keepmarble on your desktop</h1>
          <div className="mt-6 flex flex-col items-start gap-4">
            {release
              ? <><p className="text-quiet">For Windows and macOS. Free, like everything here.</p><a href={release} className="btn btn-primary">Go to the installers and checksums</a></>
              : <><p className="text-quiet">The installers are not published yet. Until then, Keepmarble works in your browser, and you can install it from there.</p><Link href="/app" className="btn btn-primary">Open Keepmarble</Link></>}
          </div>
          <dl className="mt-12 divide-y divide-line border-t border-line">
            {parts.map(([name, text]) => <div key={name} className="grid gap-x-8 gap-y-1 py-6 md:grid-cols-[1fr_2fr]"><dt className="text-lg font-semibold">{name}</dt><dd className="text-quiet">{text}</dd></div>)}
          </dl>
        </main>
      </div>
      <Footer />
    </>
  );
}
