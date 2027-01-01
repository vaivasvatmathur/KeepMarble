import { useLayoutEffect, useRef } from "react";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** A note always hangs at the same slight angle, between -1.3 and 1.3 degrees. */
export function tiltOf(id: string): number {
  let sum = 0;
  for (const c of id) sum = (sum * 31 + c.charCodeAt(0)) % 997;
  return Math.round(((sum / 996) * 2.6 - 1.3) * 100) / 100 || 0.4;
}

/** When the order changes, notes slide to their new places. Give the result to the list as its ref. */
export function usePinMoves(order: string) {
  const list = useRef<HTMLUListElement>(null);
  const places = useRef(new Map<string, [number, number]>());
  useLayoutEffect(() => {
    const now = new Map<string, [number, number]>();
    for (const el of list.current?.querySelectorAll<HTMLElement>("[data-note]") ?? []) {
      const id = el.dataset.note!, old = places.current.get(id), at: [number, number] = [el.offsetLeft, el.offsetTop];
      now.set(id, at);
      if (old && (old[0] !== at[0] || old[1] !== at[1]) && !still())
        el.animate([{ translate: `${old[0] - at[0]}px ${old[1] - at[1]}px`, zIndex: 2 }, { translate: "0 0", zIndex: 2 }], { duration: 420, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });
    }
    places.current = now;
  }, [order]);
  return list;
}

/** A copy of the note comes off its pin and falls. The note itself is already gone, so nothing waits for this. */
export function dropNote(id: string): void {
  const el = document.querySelector<HTMLElement>(`[data-note="${CSS.escape(id)}"]`);
  if (!el || still()) return;
  const box = el.getBoundingClientRect(), copy = el.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-note");
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  copy.querySelector(".pin")?.remove();
  Object.assign(copy.style, { position: "fixed", left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, zIndex: "15", pointerEvents: "none", animation: "none", listStyle: "none" });
  document.body.append(copy);
  copy.animate([{}, { rotate: "9deg", translate: "6px 24px", offset: 0.25 }, { rotate: "22deg", translate: "30px 70vh", opacity: 0 }], { duration: 620, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" })
    .finished.finally(() => copy.remove());
}
