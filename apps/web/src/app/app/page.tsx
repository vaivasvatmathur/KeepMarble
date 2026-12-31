import type { Metadata } from "next";
import { Tray } from "@/components/tray";

export const metadata: Metadata = { title: "Tray" };
export default function Page() {
  return <Tray />;
}
