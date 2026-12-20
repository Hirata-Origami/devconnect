import type { Metadata } from "next";
import { Suspense } from "react";
import { card } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/server/session";
import { signOut } from "../auth/actions";
import { GitHubSection } from "./github-section";

export const metadata: Metadata = { title: "Home" };

async function Home({ searchParams }: { searchParams: PageProps<"/home">["searchParams"] }) {
  const { profile } = await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const params = await searchParams;
  const notice =
    params.error === "link"
      ? "link"
      : typeof params.github === "string"
        ? params.github
        : undefined;
  const initials = profile.displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <section className={`${card} flex flex-col gap-5 sm:flex-row sm:items-center`}>
        <span
          aria-hidden="true"
          className="font-display grid size-20 flex-none place-items-center rounded-full bg-[var(--indigo-600)] text-2xl font-extrabold text-white"
        >
          {initials}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-display text-title font-extrabold">{profile.displayName}</h1>
          <p className="text-ink-quiet">@{profile.handle}</p>
          {profile.headline && <p className="leading-relaxed">{profile.headline}</p>}
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Roles">
            {profile.roles.map((r) => (
              <li key={r} className="bg-canvas rounded-chip px-3 py-1 text-sm">
                {r}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {profile.ageBand === "TEEN" && (
        <p className="bg-joined-soft text-on-joined-soft rounded-control p-4 text-sm">
          Your account has extra protections: only people you are connected with can message you,
          and your profile isn&apos;t suggested to adults you don&apos;t know.
        </p>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="next-steps">
        <h2 id="next-steps" className="text-heading font-semibold">
          Your work
        </h2>
        {data.user && <GitHubSection profile={profile} user={data.user} notice={notice} />}
      </section>
    </>
  );
}

export default function HomePage(props: PageProps<"/home">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12">
      <header className="flex items-center justify-between">
        <p className="font-display text-xl font-extrabold tracking-tight">devconnect</p>
        <form action={signOut}>
          <button
            type="submit"
            className="text-ink-quiet hover:text-ink min-h-11 px-2 text-sm font-semibold"
          >
            Sign out
          </button>
        </form>
      </header>
      <Suspense fallback={<p className="text-ink-quiet">Loading your profile...</p>}>
        <Home searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
