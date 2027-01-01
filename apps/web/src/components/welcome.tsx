"use client";
import { useState, type FormEvent } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { addTopics, saveMe } from "@/local/me";
import { Brand } from "./brand";
import { Spin } from "./loader";
import { useStore } from "./store";

const starters = ["Ideas", "Work", "Reading", "Recipes", "Travel", "Learning", "Home", "People", "Music", "Projects"];

/** The first minute. Everything here is optional and can be changed later. */
export function Welcome() {
  const { db } = useStore();
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  async function finish(name: string, topics: string[]) {
    setState("saving");
    try {
      const supabase = supabaseBrowser();
      await addTopics(db, supabase, topics);
      await saveMe(db, supabase, name);
    } catch (error) {
      console.warn("The welcome was not saved", error);
      setState("failed");
    }
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void finish(String(form.get("name")).trim().slice(0, 40), form.getAll("topic").map(String));
  };
  return (
    <main className="flex min-h-dvh flex-col items-center bg-raised px-5 py-8 md:justify-center">
      <form onSubmit={submit} className="flex w-full max-w-xl flex-col gap-10">
        <Brand />
        <div>
          <h1 className="text-4xl md:text-5xl">Welcome. Let’s make this yours.</h1>
          <p className="mt-3 text-lg text-quiet">Two small questions, then your tray is ready.</p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="name" className="display text-2xl">What should we call you?</label>
          <input id="name" name="name" maxLength={40} autoComplete="given-name" className="field max-w-sm" />
          <p className="text-sm text-quiet">Only you see this.</p>
        </div>
        <fieldset>
          <legend className="display text-2xl">What do you want to keep?</legend>
          <p className="mt-1 text-sm text-quiet">Pick a few topics. Notes that clearly fit sort themselves, and you can place the rest.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {starters.map((t) => (
              <label key={t} className="btn cursor-pointer has-checked:border-accent has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)">
                <input type="checkbox" name="topic" value={t} className="sr-only" />{t}
              </label>
            ))}
          </div>
        </fieldset>
        {state === "failed" && <p role="alert" className="text-alert">That was not saved. Check your connection, then try again.</p>}
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-primary min-h-12 px-6 text-base" disabled={state === "saving"}>{state === "saving" && <Spin />}{state === "saving" ? "Setting up…" : "Open my tray"}</button>
          <button type="button" className="btn min-h-12 border-transparent px-4 text-base" disabled={state === "saving"} onClick={() => void finish("", [])}>Skip for now</button>
        </div>
      </form>
    </main>
  );
}
