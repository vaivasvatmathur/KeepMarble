import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { Footer } from "@/components/footer";
import { TourVideo } from "@/components/tour-video";

export const metadata: Metadata = { title: "Tour", description: "A short video that shows where everything is in Keepmarble." };
export default function Page() {
  return (
    <>
      <div id="top" className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-8 md:px-8 md:py-10">
        <header className="flex items-center justify-between"><Link href="/"><Brand /></Link><Link href="/app" className="btn btn-primary">Open Keepmarble</Link></header>
        <main>
          <h1 className="text-4xl tracking-[-0.03em] md:text-5xl">Where everything is</h1>
          <p className="mt-3 mb-8 text-lg text-quiet">Follow the pointer, or choose a line to jump to it.</p>
          <TourVideo />
        </main>
      </div>
      <Footer />
    </>
  );
}
