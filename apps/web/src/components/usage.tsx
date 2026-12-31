"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

const names: Record<string, string> = { ai_answers: "AI answers", web_lookups: "Web lookups" };
export function Usage() {
  const [rows, setRows] = useState<{ kind: string; used: number; per_day: number }[] | null>(null);
  useEffect(() => {
    void supabaseBrowser().rpc("my_usage").then(({ data }) => setRows(data ?? []));
  }, []);
  return (
    <section className="flex flex-col gap-3 p-5">
      <div><h2 className="font-semibold">Used today</h2><p className="text-quiet">Counts start again at midnight UTC. Matching passages are never counted.</p></div>
      {rows?.length === 0 && <p>Your use could not be read. Check your connection.</p>}
      {rows?.map((r) => (
        <div key={r.kind} className="flex flex-col gap-1.5">
          <p className="flex justify-between text-sm"><span>{names[r.kind]}</span><span className="tabular-nums">{r.used} of {r.per_day}</span></p>
          <progress aria-label={names[r.kind]} value={r.used} max={r.per_day} className="h-1.5 w-full overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-accent" />
        </div>
      ))}
    </section>
  );
}
