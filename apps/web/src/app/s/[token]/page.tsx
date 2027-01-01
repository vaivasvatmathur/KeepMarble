import type { GlassColour } from "@keepmarble/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Brand, TopicDot } from "@/components/brand";
import { Tile } from "@/components/site-logo";
import { siteById, siteIdOf } from "@/lib/links";
import { hostOf } from "@/lib/source";
import { supabaseServer } from "@/lib/supabase-server";

interface SharedNote { title: string; text: string; url: string | null; siteName: string | null; summary: string | null }
interface Shared { name: string; colour: GlassColour; expiresAt: string; notes: SharedNote[] }

export const metadata: Metadata = { title: "Shared notes", robots: { index: false, follow: false }, referrer: "no-referrer" };
const until = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", timeZone: "UTC" });

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { data, error } = await (await supabaseServer()).rpc("shared_topic", { p_token: (await params).token });
  if (error) throw new Error("The shared notes could not be read");
  if (!data) notFound();
  const shared = data as Shared;
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-10 px-5 py-8">
      <header><Link href="/"><Brand /></Link></header>
      <main className="flex flex-1 flex-col gap-6">
        <div>
          <h1 className="flex items-center gap-3 text-4xl"><TopicDot colour={shared.colour} />{shared.name}</h1>
          <p className="mt-2 text-quiet">{shared.notes.length} shared {shared.notes.length === 1 ? "note" : "notes"}. This link works until {until.format(new Date(shared.expiresAt))}.</p>
        </div>
        {shared.notes.length === 0 && <p>These notes are no longer shared.</p>}
        <ul className="flex flex-col gap-3">
          {shared.notes.map((n, i) => (
            <li key={i} className="panel p-5">
              <h2 className="text-2xl wrap-anywhere">{n.title || (n.url ? hostOf(n.url) : "Untitled note")}</h2>
              {n.url && /^https?:/i.test(n.url) && <p className="mt-1 text-sm"><a href={n.url} rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-2 underline"><Tile colour={siteById(siteIdOf(n.url)).colour} site={siteById(siteIdOf(n.url))} /><span className="truncate">{n.siteName || hostOf(n.url)}</span></a></p>}
              {(n.text || n.summary) && <p className="mt-2 wrap-anywhere whitespace-pre-wrap text-quiet">{n.text || n.summary}</p>}
            </li>
          ))}
        </ul>
      </main>
      <footer className="border-t border-line pt-6 text-sm text-quiet">Shared from Keepmarble. <Link href="/" className="underline">Keep your own thoughts</Link></footer>
    </div>
  );
}
