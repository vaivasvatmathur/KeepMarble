import Link from "next/link";
import { Brand } from "@/components/brand";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-5 px-5">
      <Brand />
      <h1 className="text-3xl">There is nothing here</h1>
      <p className="text-quiet">The page may have moved, or a shared link may have run out. If someone sent you this, ask them for a new link.</p>
      <Link href="/" className="btn btn-primary">Go to the start</Link>
    </main>
  );
}
