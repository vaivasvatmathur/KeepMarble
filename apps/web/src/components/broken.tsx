"use client";
import { useEffect } from "react";

export function Broken({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error("The page stopped", error.digest ?? error.name), [error]);
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-start gap-4 px-5 py-16">
      <h1 className="text-4xl">This page stopped working</h1>
      <p className="text-quiet">Your notes are safe on this device. Try again. If it keeps happening, reload the page.</p>
      <div className="flex gap-2"><button className="btn btn-primary" onClick={reset}>Try again</button><button className="btn" onClick={() => location.reload()}>Reload</button></div>
    </div>
  );
}
