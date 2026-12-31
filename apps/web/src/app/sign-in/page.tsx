import type { Metadata } from "next";
import { Suspense } from "react";
import { SignIn } from "@/components/sign-in";

export const metadata: Metadata = { title: "Sign in" };
export default function Page() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-semibold">Sign in to Keepmarble</h1>
      <Suspense><SignIn /></Suspense>
    </main>
  );
}
