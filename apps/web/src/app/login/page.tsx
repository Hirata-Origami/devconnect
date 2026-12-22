import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { button, card } from "@/components/ui";
import { isAdultsOnly } from "@/server/platform";
import { signInWithProvider } from "../auth/actions";
import { EmailForm } from "./email-form";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  oauth: "We couldn't start that sign-in. Try again, or use another option.",
  provider: "That sign-in option isn't available.",
  callback:
    "That sign-in didn't finish. The link may have expired or been used already. Try again.",
};

async function ErrorNotice({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const params = await searchParams;
  const code = typeof params.error === "string" ? params.error : undefined;
  if (!code) return null;
  // Fixed messages only: text from the URL is never shown, so a crafted link can't phish.
  return (
    <p role="alert" className="bg-danger-soft text-danger rounded-control p-4 text-sm font-medium">
      {ERRORS[code] ?? "Something went wrong signing you in."}
    </p>
  );
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"
      />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.6 18.3 5 18.3 5c.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5z" />
    </svg>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-6 py-16 md:grid-cols-2 md:px-10">
      <section className="flex flex-col gap-5">
        <Link href="/" className="font-display w-fit text-2xl font-extrabold tracking-tight">
          devconnect
        </Link>
        <h1 className="font-display text-display font-extrabold text-balance">Take your seat</h1>
        <p className="text-ink-quiet max-w-prose text-lg leading-relaxed">
          Sign in with any account. You can link GitHub later, and that is what fills your profile
          with real work.
        </p>
      </section>

      <section className={`${card} flex flex-col gap-6`} aria-label="Sign-in options">
        <Suspense fallback={null}>
          <ErrorNotice searchParams={props.searchParams} />
        </Suspense>
        <form action={signInWithProvider} className="flex flex-col gap-3">
          <button type="submit" name="provider" value="google" className={button.secondary}>
            <GoogleIcon /> Continue with Google
          </button>
          <button type="submit" name="provider" value="github" className={button.secondary}>
            <GitHubIcon /> Continue with GitHub
          </button>
        </form>
        <div className="text-ink-quiet flex items-center gap-3 text-sm">
          <span className="bg-line h-px flex-1" />
          or
          <span className="bg-line h-px flex-1" />
        </div>
        <EmailForm />
        <p className="text-ink-quiet text-sm">
          You must be {isAdultsOnly() ? 18 : 13} or older to use DevConnect.
        </p>
      </section>
    </main>
  );
}
