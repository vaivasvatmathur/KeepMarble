"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Says which chapter is in the middle of the screen. The scene follows with CSS alone, so nothing is rendered again while scrolling. */
export function Story({ scene, children }: { scene: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const story = ref.current!, chapters = [...story.querySelectorAll("[data-chapter]")];
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        story.dataset.at = String(chapters.indexOf(e.target));
        for (const c of chapters) c.toggleAttribute("data-now", c === e.target);
      }
      // A chapter counts once its words are well in view. On a phone the scene covers the upper half.
    }, { rootMargin: matchMedia("(min-width: 64rem)").matches ? "-40% 0px -59% 0px" : "-68% 0px -31% 0px" });
    for (const c of chapters) seen.observe(c);
    return () => seen.disconnect();
  }, []);
  return <div ref={ref} className="story" data-at="0">{scene}{children}</div>;
}
