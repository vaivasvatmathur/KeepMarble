import Link from "next/link";
import { Brand } from "@/components/brand";
import { GlassMarble } from "@/components/site/glass-marble";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-5 px-5">
      <Brand />
      <span className="mt-6 block w-28 rolls-once"><GlassMarble first look="private" sizes="112px" /></span>
      <h1 className="text-5xl">There is nothing here</h1>
      <p className="text-quiet">The page may have moved, or a shared link may have run out. If someone sent you this, ask them for a new link.</p>
      <Link href="/" className="btn btn-primary">Go to the start</Link>
    </main>
  );
}
