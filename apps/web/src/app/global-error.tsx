"use client";
import "./globals.css";
import { Broken } from "@/components/broken";

export default function GlobalError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en"><body><title>Keepmarble</title><Broken {...props} /></body></html>;
}
