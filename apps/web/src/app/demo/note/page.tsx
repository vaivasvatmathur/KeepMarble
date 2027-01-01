import { Suspense } from "react";
import { Loader } from "@/components/loader";
import { NotePage } from "@/components/note-page";

export default function Page() {
  return <Suspense fallback={<div role="status" className="grid min-h-[60dvh] place-items-center"><Loader big>Opening the note…</Loader></div>}><NotePage /></Suspense>;
}
