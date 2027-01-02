import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { SignIn } from "@/components/sign-in";
import { HeroTray } from "@/demo/hero-tray";

export const metadata: Metadata = { title: "Sign in" };
export default function Page() {
  return (
    <main className="grid min-h-dvh grid-cols-1 bg-raised lg:grid-cols-2">
      <div className="flex flex-col p-6 md:p-10">
        <Link href="/" className="self-start"><Brand /></Link>
        <div className="m-auto flex w-full max-w-sm flex-col gap-6 py-12">
          <div>
            <h1 className="screen-title">Sign in to Keepmarble</h1>
            <p className="mt-2 text-quiet">We email you a link. There is no password to remember.</p>
          </div>
          <Suspense><SignIn /></Suspense>
        </div>
      </div>
      <div className="hidden lg:block"><HeroTray className="h-full" /></div>
    </main>
  );
}
