"use client";
import { glass } from "@keepmarble/ui";
import { useLiveQuery } from "dexie-react-hooks";
import { Inbox, MessageCircleQuestion, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import type { Notice } from "@/local/db";
import { loadMe } from "@/local/me";
import { Brand } from "./brand";
import { Opening } from "./loader";
import { Palette } from "./palette";
import { useStore, type SyncState } from "./store";
import { Tour } from "./tour";
import { Waiting } from "./waiting";
import { Welcome } from "./welcome";
import { Wordmark } from "./wordmark";
import { ZoneNotice } from "./zone-notice";

// Brief joins this list when it works.
const places = [
  { href: "/app", label: "Tray", icon: Inbox, colour: glass.leaf },
  { href: "/app/today", label: "Today", icon: Sun, colour: "#b9801c" },
  { href: "/app/ask", label: "Ask", icon: MessageCircleQuestion, colour: glass.cobalt },
  { href: "/app/settings", label: "Settings", icon: Settings, colour: glass.plum },
];
const syncText: Record<SyncState, string> = {
  saved: "All changes saved",
  saving: "Saving…",
  offline: "Offline. Changes are kept on this device.",
  device: "Kept on this device only.",
  problem: "Not synced yet. We will keep trying.",
};
const syncDot: Record<SyncState, string> = { saved: "#2b9a6a", saving: "var(--edge)", offline: "#d6a03c", device: "var(--edge)", problem: "var(--alert)" };
const noticeText = ({ kind, title }: Notice) => {
  const name = title ? `“${title}”` : "A note";
  if (kind === "conflict") return `${name} was changed in two places. The later edit is showing. Open the note to see the other version.`;
  if (kind === "file_refused") return "A picture is only on this device. You may be out of file space. Delete a note with a picture for good to make room.";
  if (kind === "deleted_elsewhere") return `${name} was deleted on another device.`;
  if (kind === "time_refused") return `The last change to the reminder or deletion rule of ${name} was not saved. Open the note and set it again.`;
  return `${name} is only on this device. You may have reached the note limit. Delete a note for good, then edit this one to try again.`;
};

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  // An open note belongs to the tray.
  const at = places.findIndex((p) => p.href === (path === "/app/note" ? "/app" : path));
  const { db, sync } = useStore();
  const notices = useLiveQuery(() => db.notices.toArray(), [db]) ?? [];
  const me = useLiveQuery(async () => (await db.me.get("me")) ?? null, [db]);
  const [unknown, setUnknown] = useState(false);
  // Without an answer from the server the app opens anyway.
  useEffect(() => void loadMe(db, supabaseBrowser()).catch(() => setUnknown(true)), [db]);
  if (me === undefined || (me === null && !unknown)) return <Opening>Opening your notes…</Opening>;
  if (me && !me.welcomed) return <Welcome />;
  return (
    <div className="min-h-dvh pb-24 md:pb-0">
      <a href="#main" className="btn sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-30">Skip to content</a>
      <header className="top-bar">
        <Link href="/app" aria-label="Keepmarble" className="flex-none rounded-full"><span className="lg:hidden"><Brand compact /></span><span className="hidden lg:inline"><Brand /></span></Link>
        <nav aria-label="Main" className="nav" style={{ "--at": at, "--tile": places[at]?.colour } as CSSProperties}>
          {at >= 0 && <span aria-hidden className="nav-ink" />}
          {places.map(({ href, label, icon: Icon, colour }) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="nav-link" style={{ "--tile": colour } as CSSProperties}>
              <span className="nav-icon"><Icon size={17} strokeWidth={2} aria-hidden /></span>{label}
            </Link>
          ))}
        </nav>
        <Palette />
        <p role="status" className="flex flex-none items-center gap-2 text-[0.8125rem] text-quiet"><span aria-hidden className="dot size-2!" data-busy={sync === "saving" || undefined} style={{ background: syncDot[sync] }} /><span className={sync === "saved" || sync === "saving" ? "sr-only xl:not-sr-only" : "max-w-32 leading-tight"}>{syncText[sync]}</span></p>
      </header>
      <div>
        <Tour />
        <ZoneNotice />
        <Waiting most={path === "/app/today" ? Infinity : 2} />
        {notices.length > 0 && (
          <ul aria-label="Notices" className="mx-4 mt-4 flex flex-col gap-2 md:mx-8">
            {notices.map((n) => (
              <li key={n.seq} className="panel flex items-center gap-3 p-3">
                <p className="flex-1">{noticeText(n)}</p>
                <button className="btn" onClick={() => void db.notices.delete(n.seq)}>Dismiss</button>
              </li>
            ))}
          </ul>
        )}
        <main id="main" tabIndex={-1} className="px-4 py-6 outline-none md:px-8 md:py-8">{children}</main>
        <div className="px-4 pt-16 pb-8 md:px-8"><Wordmark className="mx-auto max-w-7xl" /></div>
      </div>
    </div>
  );
}
