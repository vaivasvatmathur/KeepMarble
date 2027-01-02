import type { Metadata } from "next";
import { AskChat } from "@/components/ask-chat";

export const metadata: Metadata = { title: "Ask" };
export default function Page() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="screen-title">Ask</h1>
        <p className="mt-2 text-lg text-quiet">Answers come from your notes and show their sources. Private notes are never used.</p>
      </div>
      <AskChat />
    </div>
  );
}
