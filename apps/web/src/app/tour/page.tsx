import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { SiteHeader } from "@/components/site-header";
import { TourVideo } from "@/components/tour-video";

export const metadata: Metadata = { title: "Tour", description: "A short video that shows where everything is in Keepmarble." };
export default function Page() {
  return (
    <>
      <SiteHeader at="/tour" />
      <div id="top" className="mx-auto flex max-w-6xl flex-col gap-10 px-5 pt-28 pb-8 md:px-8 md:pb-10">
        <main>
          <h1 className="text-5xl md:text-6xl">Where everything is</h1>
          <p className="mt-3 mb-8 text-lg text-quiet">Follow the pointer, or choose a line to jump to it.</p>
          <TourVideo />
        </main>
      </div>
      <Footer />
    </>
  );
}
