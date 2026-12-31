"use client";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { MarbleTray } from "@/components/marble-tray";
import { marbleOf } from "@/lib/marble-of";
import { useNow } from "@/lib/preferences";
import { sampleNotes } from "./sample";

export function HeroTray() {
  const router = useRouter();
  const now = useNow();
  const marbles = useMemo(() => sampleNotes(now).map((n) => marbleOf(n, now)), [now]);
  return <MarbleTray marbles={marbles} onOpen={() => router.push("/demo")} largest={62} className="h-72 md:h-80" />;
}
