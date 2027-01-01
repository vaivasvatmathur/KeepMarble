import { Suspense } from "react";
import { Loader } from "@/components/loader";
import { Demo } from "@/demo/demo";

export default function Page() {
  return <Suspense fallback={<div role="status" className="grid min-h-[60dvh] place-items-center"><Loader big>Setting out the marbles…</Loader></div>}><Demo /></Suspense>;
}
