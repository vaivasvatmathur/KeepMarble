import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DemoFrame } from "@/demo/demo";

export const metadata: Metadata = { title: "Demo", description: "Try Keepmarble with sample notes. No account needed." };
export default function DemoLayout({ children }: { children: ReactNode }) {
  return <DemoFrame>{children}</DemoFrame>;
}
