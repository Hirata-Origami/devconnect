"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}` : (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
}

const provider = z.enum(["google", "github"]);

export async function signInWithProvider(formData: FormData) {
  const parsed = provider.safeParse(formData.get("provider"));
  if (!parsed.success) redirect("/login?error=provider");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: parsed.data,
    options: { redirectTo: `${await origin()}/auth/callback` },
  });
  if (error || !data.url) redirect("/login?error=oauth");
  redirect(data.url);
}

export type EmailState = { status: "idle" | "sent" | "error"; message?: string };

export async function signInWithEmail(_prev: EmailState, formData: FormData): Promise<EmailState> {
  const email = z.email().safeParse(String(formData.get("email") ?? "").trim());
  if (!email.success) return { status: "error", message: "Enter a valid email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${await origin()}/auth/callback` },
  });
  if (error) {
    return {
      status: "error",
      message:
        error.status === 429
          ? "Too many sign-in emails were sent. Wait a few minutes and try again."
          : "We couldn't send the sign-in email. Try again, or use Google or GitHub.",
    };
  }
  return { status: "sent", message: `Check ${email.data} for a sign-in link.` };
}

export async function linkGitHub() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.linkIdentity({
    provider: "github",
    options: { redirectTo: `${await origin()}/auth/callback?next=/home` },
  });
  if (error || !data.url) redirect("/home?error=link");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
