import type { Metadata } from "next";
import { Suspense } from "react";
import { NotePage } from "@/components/note-page";

export const metadata: Metadata = { title: "Note" };
// The ID is a query value, so this page stays static and opens offline.
export default function Page() {
  return <Suspense><NotePage /></Suspense>;
}
