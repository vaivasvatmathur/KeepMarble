"use client";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { env } from "@/env";
import { Spin } from "./loader";
import { supabaseBrowser } from "@/lib/supabase-browser";

export function SignIn() {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const badLink = useSearchParams().get("problem") === "link";
  const redirectTo = () => `${location.origin}/auth/callback`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    setState("sending");
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
    setState(error ? "failed" : "sent");
  }

  if (state === "sent") {
    return <p role="status">Check your email. Open the link in this browser to sign in.</p>;
  }
  return (
    <>
      {badLink && state === "idle" && (
        <p role="alert" className="text-alert">
          That link did not work. It may be old, or from another browser. Send a new one.
        </p>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required autoComplete="email" className="field" />
        <button className="btn btn-primary" disabled={state === "sending"}>
          {state === "sending" && <Spin />}{state === "sending" ? "Sending…" : "Email me a sign-in link"}
        </button>
        {state === "failed" && (
          <p role="alert" className="text-alert">The email was not sent. Wait a minute, then try again.</p>
        )}
      </form>
      {env.NEXT_PUBLIC_GOOGLE_SIGN_IN === "on" && (
        <button
          className="btn"
          onClick={() =>
            supabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } })
          }
        >
          Continue with Google
        </button>
      )}
    </>
  );
}
