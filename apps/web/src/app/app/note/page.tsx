import type { Metadata } from "next";
import { Suspense } from "react";
import { Loader } from "@/components/loader";
import { NotePage } from "@/components/note-page";

export const metadata: Metadata = { title: "Note" };
// The ID is a query value, so this page stays static and opens offline.
export default function Page() {
  return <Suspense fallback={<div role="status" className="grid min-h-[60dvh] place-items-center"><Loader big>Opening the note…</Loader></div>}><NotePage /></Suspense>;
}
