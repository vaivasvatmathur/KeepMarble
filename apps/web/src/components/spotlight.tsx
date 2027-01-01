"use client";
import { useEffect, useState } from "react";

interface Place { x: number; y: number; w: number; h: number; text: string }
const PAD = 8, TIP = 52;
/** The thing itself if it is on this page, or else the way to it. */
function look(target: string, point: string, way: string, wayPoint: string): Place | null {
  // A dialog has the person's attention already.
  if (document.querySelector("dialog[open]")) return null;
  for (const [find, text] of [[target, point], [way, wayPoint]] as const) {
    // A phone and a wide screen have different menus, and one of them is hidden.
    const el = [...document.querySelectorAll(find)].find((e) => e.getClientRects().length), box = (el?.closest("[data-spot]") ?? el)?.getBoundingClientRect();
    if (box?.width) return { x: box.left - PAD, y: box.top - PAD, w: box.width + PAD * 2, h: box.height + PAD * 2, text };
  }
  return null;
}

/**
 * Rings the next thing to press and dims the rest. It never takes a click or the focus, and the light
 * comes back at the first click or key. The tour's own card says the same in words.
 */
export function Spotlight({ target, point, way, wayPoint }: { target: string; point: string; way: string; wayPoint: string }) {
  const [place, setPlace] = useState<Place | null>(null);
  const [dim, setDim] = useState(true);
  useEffect(() => {
    let last = "", brought = false;
    const follow = () => {
      // Brings it into view once, if it is further down the page.
      const el = brought ? null : document.querySelector(target);
      if (el) {
        brought = true;
        const { top, bottom } = el.getBoundingClientRect();
        if (top < 90 || bottom > innerHeight - 90) el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
      const next = look(target, point, way, wayPoint), key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      setPlace(next);
    };
    const timer = setInterval(follow, 150);
    addEventListener("scroll", follow, { passive: true, capture: true });
    addEventListener("resize", follow);
    return () => {
      clearInterval(timer);
      removeEventListener("scroll", follow, { capture: true });
      removeEventListener("resize", follow);
    };
  }, [target, point, way, wayPoint]);
  useEffect(() => {
    const light = (e: Event) => {
      if (!(e instanceof KeyboardEvent && ["Tab", "Shift"].includes(e.key))) setDim(false);
    };
    addEventListener("pointerdown", light);
    addEventListener("keydown", light);
    return () => {
      removeEventListener("pointerdown", light);
      removeEventListener("keydown", light);
    };
  }, []);

  if (!place) return null;
  const below = place.y + place.h + TIP < innerHeight;
  const middle = Math.min(innerWidth - 120, Math.max(120, place.x + place.w / 2));
  return (
    <div aria-hidden className="pointer-events-none">
      <div className="spot" data-dim={dim} style={{ left: place.x, top: place.y, width: place.w, height: place.h }} />
      <p className={`spot-tip ${below ? "spot-tip-below" : "spot-tip-above"}`} style={{ left: middle, top: below ? place.y + place.h + 12 : place.y - 12 }}>{place.text}</p>
    </div>
  );
}
