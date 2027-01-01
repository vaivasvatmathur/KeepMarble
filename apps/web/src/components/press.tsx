"use client";
import { useEffect } from "react";

const PRESSABLE = ".btn, .icon-btn, .filter, .chip, .nav-link, .site-link";
/** A ring of light spreads from the exact spot that was pressed. One listener serves every button. */
export function Press() {
  useEffect(() => {
    const last = new WeakMap<HTMLElement, Animation>();
    const press = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>(PRESSABLE) : null;
      if (!el || el.matches(":disabled") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const box = el.getBoundingClientRect();
      el.style.setProperty("--px", `${e.clientX - box.left}px`);
      el.style.setProperty("--py", `${e.clientY - box.top}px`);
      el.dataset.pressed = "";
      const light = el.animate([{ opacity: 0.34, scale: 0 }, { opacity: 0, scale: 1 }], { duration: 520, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", pseudoElement: "::after" });
      last.set(el, light);
      // A second press while the first still glows keeps the layer until its own light is gone.
      light.onfinish = light.oncancel = () => { if (last.get(el) === light) delete el.dataset.pressed; };
    };
    addEventListener("pointerdown", press, { passive: true });
    return () => removeEventListener("pointerdown", press);
  }, []);
  return null;
}
