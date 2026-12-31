import { Suspense } from "react";
import { NotePage } from "@/components/note-page";

export default function Page() {
  return <Suspense><NotePage /></Suspense>;
}
