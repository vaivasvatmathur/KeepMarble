"use client";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { env } from "@/env";
import { Spin } from "./loader";
import { supabaseBrowser } from "@/lib/supabase-browser";

export function SignIn() {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [email, setEmail] = useState("");
  const badLink = useSearchParams().get("problem") === "link";
  const redirectTo = () => `${location.origin}/auth/callback`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("sending");
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
    setState(error ? "failed" : "sent");
  }

  if (state === "sent") return <SignInCode email={email} />;
  return (
    <>
      {badLink && state === "idle" && (
        <p role="alert" className="text-alert">
          That link did not work. It may be old, or from another browser. Send a new one.
        </p>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />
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

/** The link opens in the person's browser. The desktop app and other devices need the code. */
function SignInCode({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "checking" | "wrong">("idle");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = String(new FormData(event.currentTarget).get("code")).replace(/\D/g, "");
    setState("checking");
    const { error } = await supabaseBrowser().auth.verifyOtp({ email, token, type: "email" });
    if (error) setState("wrong");
    else location.assign("/app");
  }
  return (
    <>
      <p role="status">Check your email. Open the link in this browser to sign in.</p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label htmlFor="code">Or type the code from the email</label>
        <input id="code" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={12} className="field text-center text-2xl! tracking-[0.35em] tabular-nums" />
        <button className="btn" disabled={state === "checking"}>{state === "checking" && <Spin />}{state === "checking" ? "Checking…" : "Sign in with the code"}</button>
        {state === "wrong" && <p role="alert" className="text-alert">That code did not work. It may be old. Check the newest email.</p>}
      </form>
    </>
  );
}
