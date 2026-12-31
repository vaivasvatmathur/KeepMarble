import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { StoreProvider } from "@/components/store";

export default function AppLayout({ children }: { children: ReactNode }) {
  return <StoreProvider><Shell>{children}</Shell></StoreProvider>;
}
