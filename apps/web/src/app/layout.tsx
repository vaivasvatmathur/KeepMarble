import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Shantell_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { env } from "@/env";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-body" });
// Only for notes on the board, which look handwritten.
const hand = Shantell_Sans({ subsets: ["latin"], variable: "--font-hand" });

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: { default: "Keepmarble", template: "%s · Keepmarble" },
  description: "Save anything, get it back on time, and ask it questions.",
  appleWebApp: { capable: true, title: "Keepmarble" },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ECEFE8" },
    { media: "(prefers-color-scheme: dark)", color: "#121715" },
  ],
};

// Runs before paint, so a chosen theme does not flash.
const applyTheme = `try{const t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${hand.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: applyTheme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
