import { getDb } from "@devconnect/db";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { card } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/server/session";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your profile" };

function suggestHandle(raw: string | undefined): string {
  return (raw ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 30);
}

async function Form() {
  const user = await requireUser();
  if (await getDb().profile.findUnique({ where: { id: user.id }, select: { id: true } })) {
    redirect("/home");
  }

  // Prefill from the sign-in provider where it gave us a name or username.
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const meta = (data?.claims.user_metadata ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof meta[k] === "string" ? (meta[k] as string) : undefined);
  const displayName = str("full_name") ?? str("name") ?? "";
  const handle = suggestHandle(
    str("user_name") ?? str("preferred_username") ?? user.email?.split("@")[0],
  );

  return <OnboardingForm defaults={{ displayName, handle }} />;
}

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-3">
        <p className="font-display text-xl font-extrabold tracking-tight">devconnect</p>
        <h1 className="font-display text-title font-extrabold">Set up your profile</h1>
        <p className="text-ink-quiet leading-relaxed">
          Four quick things. You can add skills, links and your GitHub work right after.
        </p>
      </div>
      <section className={card}>
        <Suspense fallback={<p className="text-ink-quiet">Loading...</p>}>
          <Form />
        </Suspense>
      </section>
    </main>
  );
}
