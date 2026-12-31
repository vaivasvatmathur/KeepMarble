"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Inbox, MessageCircleQuestion, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { Notice } from "@/local/db";
import { Palette } from "./palette";
import { useStore, type SyncState } from "./store";
import { Tour } from "./tour";

// Today and Brief join this list when they work.
const places = [
  { href: "/app", label: "Tray", icon: Inbox },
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
const noticeText = ({ kind, title }: Notice) => {
  const name = title ? `“${title}”` : "A note";
  if (kind === "conflict") return `${name} was changed in two places. The later edit is showing. Open the note to see the other version.`;
  if (kind === "file_refused") return "A picture is only on this device. You may be out of file space. Delete a note with a picture for good to make room.";
  if (kind === "deleted_elsewhere") return `${name} was deleted on another device.`;
  return `${name} is only on this device. You may have reached the note limit. Delete a note for good, then edit this one to try again.`;
};

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { db, sync } = useStore();
  const notices = useLiveQuery(() => db.notices.toArray(), [db]) ?? [];
  return (
    <div className="flex min-h-dvh flex-col-reverse md:flex-row">
      <a href="#main" className="btn sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10">Skip to content</a>
      <nav aria-label="Main" className="sticky bottom-0 flex justify-around border-t border-line bg-raised md:top-0 md:h-dvh md:w-24 md:flex-col md:justify-start md:gap-2 md:border-t-0 md:border-r md:py-4">
        {places.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
            className="flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-sm text-quiet aria-[current=page]:font-semibold aria-[current=page]:text-text md:flex-none">
            <Icon size={20} aria-hidden />{label}
          </Link>
        ))}
      </nav>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 px-4 pt-3 md:px-8">
          <p role="status" className="text-sm text-quiet">{syncText[sync]}</p>
          <Palette />
        </div>
        <Tour />
        {notices.length > 0 && (
          <ul aria-label="Notices" className="mx-4 mt-3 flex flex-col gap-2 md:mx-8">
            {notices.map((n) => (
              <li key={n.seq} className="panel flex items-center gap-3 p-3">
                <p className="flex-1">{noticeText(n)}</p>
                <button className="btn" onClick={() => void db.notices.delete(n.seq)}>Dismiss</button>
              </li>
            ))}
          </ul>
        )}
        <main id="main" tabIndex={-1} className="p-4 outline-none md:p-8">{children}</main>
      </div>
    </div>
  );
}
