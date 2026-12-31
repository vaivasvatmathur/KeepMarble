"use client";
import { useEffect, useRef } from "react";

/** The browser's own dialog: it traps focus, closes on Escape and gives focus back. */
export function Confirm(props: { title: string; detail: string; action: string; onConfirm: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} aria-labelledby="confirm-title" onClose={props.onClose}
      className="panel m-auto max-w-sm p-6 text-text shadow-2xl backdrop:bg-black/50">
      <h2 id="confirm-title" className="text-lg font-semibold">{props.title}</h2>
      <p className="mt-2 text-quiet">{props.detail}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn" autoFocus onClick={() => ref.current?.close()}>Cancel</button>
        <button className="btn font-semibold text-alert" onClick={() => { props.onConfirm(); ref.current?.close(); }}>{props.action}</button>
      </div>
    </dialog>
  );
}
