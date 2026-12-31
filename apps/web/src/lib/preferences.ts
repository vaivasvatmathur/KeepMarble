"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

const watchMedia = (query: string) => (done: () => void) => {
  const m = matchMedia(query);
  m.addEventListener("change", done);
  return () => m.removeEventListener("change", done);
};
const STILL = "(prefers-reduced-motion: reduce)", DARK = "(prefers-color-scheme: dark)", TOUCH = "(pointer: coarse)";
const watchStill = watchMedia(STILL), watchTouch = watchMedia(TOUCH), watchDarkMedia = watchMedia(DARK);
const watchDark = (done: () => void) => {
  const off = watchDarkMedia(done);
  addEventListener("theme", done);
  return () => {
    off();
    removeEventListener("theme", done);
  };
};
const isDark = () => {
  const chosen = document.documentElement.dataset.theme;
  return chosen ? chosen === "dark" : matchMedia(DARK).matches;
};

export const useStillness = () => useSyncExternalStore(watchStill, () => matchMedia(STILL).matches, () => true);
export const useTouch = () => useSyncExternalStore(watchTouch, () => matchMedia(TOUCH).matches, () => false);
export const useDark = () => useSyncExternalStore(watchDark, isDark, () => false);

/** The time, refreshed each minute. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
