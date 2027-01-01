"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Inbox, MessageCircleQuestion, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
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
  { href: "/app", label: "Tray", icon: Inbox },
  { href: "/app/today", label: "Today", icon: Sun },
  { href: "/app/ask", label: "Ask", icon: MessageCircleQuestion },
  { href: "/app/settings", label: "Settings", icon: Settings },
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
  const { db, sync } = useStore();
  const notices = useLiveQuery(() => db.notices.toArray(), [db]) ?? [];
  const me = useLiveQuery(async () => (await db.me.get("me")) ?? null, [db]);
  const [unknown, setUnknown] = useState(false);
  // Without an answer from the server the app opens anyway.
  useEffect(() => void loadMe(db, supabaseBrowser()).catch(() => setUnknown(true)), [db]);
  if (me === undefined || (me === null && !unknown)) return <Opening>Opening your notes…</Opening>;
  if (me && !me.welcomed) return <Welcome />;
  return (
    <div className="flex min-h-dvh flex-col-reverse md:flex-row">
      <a href="#main" className="btn sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10">Skip to content</a>
      <div className="sticky bottom-0 z-10 border-t border-line bg-raised md:top-0 md:flex md:h-dvh md:w-18 md:flex-none md:flex-col md:border-t-0 md:border-r xl:w-56">
        <Link href="/app" className="hidden h-16 items-center justify-center md:flex xl:justify-start xl:px-5"><span className="xl:hidden"><Brand compact /></span><span className="hidden xl:inline"><Brand /></span></Link>
        <nav aria-label="Main" className="flex justify-around md:flex-col md:gap-1 md:px-2 xl:px-3">
          {places.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
              className="flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-control text-xs font-medium text-quiet transition-colors hover:text-text aria-[current=page]:text-text md:flex-none md:aria-[current=page]:bg-surface xl:min-h-10 xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-sm">
              <Icon size={18} strokeWidth={1.75} aria-hidden />{label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line bg-raised px-4 py-2 md:px-8">
          <Palette />
          <p role="status" className="flex items-center gap-2 text-sm text-quiet"><span aria-hidden className="dot size-2!" style={{ background: syncDot[sync] }} />{syncText[sync]}</p>
        </div>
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
        <div className="px-4 pt-16 pb-8 md:px-8"><Wordmark className="mx-auto max-w-6xl" /></div>
      </div>
    </div>
  );
}
