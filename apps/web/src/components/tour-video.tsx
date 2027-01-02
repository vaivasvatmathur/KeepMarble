"use client";
import { Play, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Loader } from "./loader";
import chapters from "./tour-chapters.json";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The film of the tour. Everything it shows is also written beside it, and each line jumps to its place. */
export function TourVideo({ play = false }: { play?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [now, setNow] = useState(-1);
  const jump = (at: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = at;
    void v.play().catch(() => undefined);
  };
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div>
        {failed ? <p role="alert" className="panel p-6">The video did not load. It needs a connection. The steps are all written here.</p> : (
          <div className="relative">
          <video ref={video} src="/tour/tour.mp4" poster="/tour/poster.jpg" controls muted playsInline autoPlay={play} preload="metadata" onError={() => setFailed(true)} onTimeUpdate={(e) => { const t = e.currentTarget.currentTime; setNow(t > 0 ? chapters.findLastIndex((c) => c.at <= t + 0.05) : -1); }} onWaiting={() => setWaiting(true)} onPlaying={() => setWaiting(false)} onCanPlay={() => setWaiting(false)}
            aria-label="Tour of Keepmarble" className="aspect-[16/10] w-full rounded-panel border border-line bg-[#0e1916]" />
          {waiting && <div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="rounded-panel bg-raised px-5 py-3"><Loader>Loading the video…</Loader></div></div>}
          </div>
        )}
        <p className="mt-2 text-sm text-quiet">No sound. The words are in the picture and in the list.</p>
      </div>
      <ol className="divide-y divide-line self-start border-y border-line">
        {chapters.map((c, i) => (
          <li key={c.at}>
            <button type="button" aria-current={i === now ? "step" : undefined} className="film-line" onClick={() => jump(c.at)}>
              <span className="w-9 flex-none text-sm leading-6 text-quiet tabular-nums">{clock(c.at)}</span>
              <span><span className="block font-semibold">{c.title}</span><span className="block text-sm text-quiet">{c.where}</span></span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function WatchTour({ className = "btn" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><Play size={15} aria-hidden />Watch the video</button>
      {open && <Film onClose={() => setOpen(false)} />}
    </>
  );
}
function Film({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} aria-labelledby="film-title" onClose={onClose} className="panel m-auto max-h-[calc(100dvh-2rem)] w-[min(72rem,calc(100vw-2rem))] overflow-y-auto p-5 text-text shadow-2xl backdrop:bg-black/60 md:p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id="film-title" className="text-2xl">Where everything is</h2>
        <button type="button" className="icon-btn" aria-label="Close the video" onClick={() => dialog.current?.close()}><X size={20} aria-hidden /></button>
      </div>
      <TourVideo play />
    </dialog>
  );
}
