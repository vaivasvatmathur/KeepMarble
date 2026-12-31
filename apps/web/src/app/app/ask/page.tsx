import type { Metadata } from "next";
import { Ask } from "@/components/ask";

export const metadata: Metadata = { title: "Ask" };
export default function Page() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-semibold">Ask</h1>
      <p className="text-quiet">Shows the parts of your notes that match a question. Private notes are left out.</p>
      <Ask />
    </div>
  );
}
