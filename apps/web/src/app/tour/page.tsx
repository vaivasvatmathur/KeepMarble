import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { PageTop } from "@/components/site/page-top";
import { SiteHeader } from "@/components/site-header";
import { TourVideo } from "@/components/tour-video";

export const metadata: Metadata = { title: "Tour", description: "A short video that shows where everything is in Keepmarble." };
export default function Page() {
  return (
    <>
      <SiteHeader at="/tour" />
      <main>
        <PageTop title="Where everything is" look="cobalt">Follow the pointer, or choose a line to jump to it.</PageTop>
        <div className="site-wide py-12 md:py-20"><TourVideo /></div>
      </main>
      <Footer />
    </>
  );
}
