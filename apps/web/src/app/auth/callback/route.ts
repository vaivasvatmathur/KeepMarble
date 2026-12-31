import { NextResponse } from "next/server";
import { env } from "@/env";
import { supabaseServer } from "@/lib/supabase-server";

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  if (code) {
    const { error } = await (await supabaseServer()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/app", env.NEXT_PUBLIC_SITE_URL));
  }
  return NextResponse.redirect(new URL("/sign-in?problem=link", env.NEXT_PUBLIC_SITE_URL));
}
