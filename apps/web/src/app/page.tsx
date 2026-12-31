import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 p-6">
      <h1 className="text-4xl font-semibold">Keep every thought. Lose no marbles.</h1>
      <p className="text-lg text-quiet">
        Save notes, links and checklists. They work offline and follow you to every browser. Free, with no ads and no
        trackers.
      </p>
      <Link href="/app" className="btn btn-primary self-start">Open Keepmarble</Link>
    </main>
  );
}
