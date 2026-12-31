"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

const watchMedia = (query: string) => (done: () => void) => {
  const m = matchMedia(query);
  m.addEventListener("change", done);
  return () => m.removeEventListener("change", done);
};
const STILL = "(prefers-reduced-motion: reduce)", TOUCH = "(pointer: coarse)", WIDE = "(min-width: 768px)";
const watchStill = watchMedia(STILL), watchTouch = watchMedia(TOUCH), watchWide = watchMedia(WIDE);

export const useStillness = () => useSyncExternalStore(watchStill, () => matchMedia(STILL).matches, () => true);
export const useWide = () => useSyncExternalStore(watchWide, () => matchMedia(WIDE).matches, () => false);
export const useTouch = () => useSyncExternalStore(watchTouch, () => matchMedia(TOUCH).matches, () => false);

/** The time, refreshed each minute. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
