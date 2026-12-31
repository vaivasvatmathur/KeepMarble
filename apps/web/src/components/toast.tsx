"use client";
import { useCallback, useEffect, useState } from "react";

interface Message { text: string; undo?: (() => void) | undefined; at: number }
const SHOWN_MS = 7000;

export function useToast() {
  const [message, setMessage] = useState<Message | null>(null);
  const show = useCallback((text: string, undo?: () => void) => setMessage({ text, undo, at: Date.now() }), []);
  const hide = useCallback(() => setMessage(null), []);
  return { message, show, hide };
}

/** Says what just happened. Undo is never the only way back: the bin keeps the note too. */
export function Toast({ message, hide }: Omit<ReturnType<typeof useToast>, "show">) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!message || held) return;
    const timer = setTimeout(hide, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [message, held, hide]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-4 md:bottom-6">
      {message && (
        <div key={message.at} className="toast pointer-events-auto" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
          <span className="min-w-0 truncate">{message.text}</span>
          {message.undo && <button className="font-semibold underline underline-offset-2" onClick={() => { message.undo?.(); hide(); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}
