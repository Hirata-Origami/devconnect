import type { Metadata } from "next";
import { Suspense } from "react";
import { button, card } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/server/session";
import { linkGitHub, signOut } from "../auth/actions";

export const metadata: Metadata = { title: "Home" };

function SeatRing() {
  return (
    <span
      aria-hidden="true"
      className="border-seat bg-seat-soft grid size-12 flex-none place-items-center rounded-full border-[3px] border-dashed"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
    </span>
  );
}

async function Home({ searchParams }: { searchParams: PageProps<"/home">["searchParams"] }) {
  const { profile } = await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const hasGitHub = data.user?.identities?.some((i) => i.provider === "github") ?? false;
  const linkFailed = (await searchParams).error === "link";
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
          Open seats on your profile
        </h2>
        {!hasGitHub ? (
          <div className={`${card} flex flex-col gap-4 sm:flex-row sm:items-center`}>
            <SeatRing />
            <div className="flex-1">
              <p className="font-semibold">Link GitHub</p>
              <p className="text-ink-quiet text-sm leading-relaxed">
                DevConnect reads your repositories to show what you have actually built. You choose
                which repos, and private code is never shown.
              </p>
              {linkFailed && (
                <p role="alert" className="text-danger mt-2 text-sm font-medium">
                  Linking didn&apos;t finish. Try again.
                </p>
              )}
            </div>
            <form action={linkGitHub}>
              <button type="submit" className={button.primary}>
                Link GitHub
              </button>
            </form>
          </div>
        ) : (
          <div className={`${card} flex items-center gap-4`}>
            <span
              aria-hidden="true"
              className="bg-joined grid size-12 flex-none place-items-center rounded-full text-white"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <p>
              <span className="font-semibold">GitHub linked.</span>{" "}
              <span className="text-ink-quiet">Repo analysis arrives in the next update.</span>
            </p>
          </div>
        )}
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
