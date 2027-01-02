"use client";
import type { Marble, Tray } from "@keepmarble/marbles";
import { AlarmClock, Pin, Trash2 } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { useStillness, useTouch } from "@/lib/preferences";

export interface MarbleTrayHandle {
  shatter(id: string): void;
  roll(ids: readonly string[]): void;
}
const none: readonly string[] = [];
export type Zone = "clock" | "pin" | "bin";
const zoneWords = { clock: { icon: AlarmClock, text: "Drop to be reminded" }, pin: { icon: Pin, text: "Drop to pin" }, bin: { icon: Trash2, text: "Drop to bin" } };
const allZones = Object.keys(zoneWords) as Zone[];

interface Props {
  marbles: readonly Marble[];
  focused?: string | null;
  /** Joined to the focused marble by a thread. */
  related?: readonly string[];
  onOpen: (id: string) => void;
  /** Without this, marbles can be moved but not dropped on an action. */
  onZone?: (id: string, zone: Zone) => void;
  largest?: number;
  className?: string;
  ref?: Ref<MarbleTrayHandle>;
}

type OrientationWithPermission = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

/** The picture. Everything in it is also in the list beside it, so it is hidden from screen readers. */
export function MarbleTray({ marbles, focused = null, related = none, onOpen, onZone, largest = 33, className = "", ref }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const zones = useRef<Partial<Record<Zone, HTMLElement | null>>>({});
  const tray = useRef<Tray | null>(null);
  const calls = useRef({ onOpen, onZone });
  const latest = useRef({ marbles, focused, related });
  const [dragging, setDragging] = useState(false);
  const [tilting, setTilting] = useState(false);
  const stillness = useStillness(), touch = useTouch();

  useEffect(() => {
    calls.current = { onOpen, onZone };
    latest.current = { marbles, focused, related };
  });

  useEffect(() => {
    let gone = false;
    // Physics is decoration for the list, so it loads after the page can be used.
    const load = async () => {
      const { Tray } = await import("@keepmarble/marbles");
      if (gone || !canvas.current || !overlay.current) return;
      const made = new Tray({
        canvas: canvas.current,
        overlay: overlay.current,
        stillness,
        largest,
        onOpen: (id) => calls.current.onOpen(id),
        onDragStart: () => setDragging(Boolean(calls.current.onZone)),
        onDragEnd: (id, { x, y }) => {
          setDragging(false);
          for (const zone of allZones) {
            const box = zones.current[zone]?.getBoundingClientRect();
            if (box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) calls.current.onZone?.(id, zone);
          }
        },
      });
      made.setMarbles(latest.current.marbles);
      // Someone may have moved to a note while this was loading.
      made.focus(latest.current.focused, latest.current.related);
      tray.current = made;
      canvas.current.dataset.ready = made.kind;
      // For browser tests and the speed check, which need to know where a marble is.
      Object.assign(canvas.current, { tray: made });
    };
    const idle = "requestIdleCallback" in window ? requestIdleCallback(() => void load(), { timeout: 1500 }) : setTimeout(() => void load(), 200);
    return () => {
      gone = true;
      if ("cancelIdleCallback" in window) cancelIdleCallback(idle as number);
      else clearTimeout(idle);
      tray.current?.destroy();
      tray.current = null;
    };
  }, [stillness, largest]);

  useEffect(() => tray.current?.setMarbles(marbles), [marbles]);
  useEffect(() => tray.current?.focus(focused, related), [focused, related]);
  useImperativeHandle(ref, () => ({
    shatter: (id) => tray.current?.shatter(id),
    roll: (ids) => tray.current?.roll(ids),
  }), []);

  useEffect(() => {
    if (!tilting) return;
    let x = 0, y = 1;
    const turned = (e: DeviceOrientationEvent) => {
      const nx = Math.sin(((e.gamma ?? 0) * Math.PI) / 180), ny = Math.sin(((e.beta ?? 90) * Math.PI) / 180);
      // Small shakes of the hand would keep the marbles awake.
      if (Math.hypot(nx - x, ny - y) < 0.06) return;
      [x, y] = [nx, ny];
      tray.current?.tilt(x, y);
    };
    addEventListener("deviceorientation", turned);
    return () => {
      removeEventListener("deviceorientation", turned);
      tray.current?.tilt(0, 1);
    };
  }, [tilting]);

  async function toggleTilt() {
    const ask = (DeviceOrientationEvent as OrientationWithPermission).requestPermission;
    if (!tilting && ask && (await ask.call(DeviceOrientationEvent).catch(() => "denied")) !== "granted") return;
    setTilting(!tilting);
  }

  const zone = (name: Zone) => {
    const { icon: Icon, text } = zoneWords[name];
    return <div key={name} ref={(el) => { zones.current[name] = el; }} className="flex flex-1 items-center justify-center gap-2 rounded-panel border border-dashed border-white/40 bg-black/60 py-3 text-sm font-medium text-white">
      <Icon size={18} />{text}
    </div>;
  };
  return (
    <div className={`stage ${/\babsolute\b/.test(className) ? "" : "relative"} ${className}`}>
      <div aria-hidden className="absolute inset-0 overflow-hidden">
        <canvas ref={canvas} className="absolute inset-0 size-full touch-pan-y" />
        <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />
        {dragging && <div className="pointer-events-none absolute inset-x-3 top-3 flex gap-3">{allZones.map(zone)}</div>}
      </div>
      {touch && !stillness && (
        <button className="btn absolute top-2 right-2" aria-pressed={tilting} onClick={() => void toggleTilt()}>
          {tilting ? "Stop tilting" : "Tilt to roll"}
        </button>
      )}
    </div>
  );
}
