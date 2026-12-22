import type { Metadata } from "next";
import Link from "next/link";
import { ADULT_AGE, MIN_AGE } from "@/server/age";
import { isAdultsOnly } from "@/server/platform";

export const metadata: Metadata = { title: "Not available yet" };

export default function NotEligiblePage() {
  const age = isAdultsOnly() ? ADULT_AGE : MIN_AGE;
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-5 px-6 py-16">
      <h1 className="font-display text-title font-extrabold">
        DevConnect is for people {age} and older
      </h1>
      <p className="text-ink-quiet leading-relaxed">
        We couldn&apos;t create your account, and we haven&apos;t kept any of the details you
        entered. You&apos;re welcome back once you turn {age}.
      </p>
      <Link href="/" className="font-semibold underline underline-offset-4">
        Back to the home page
      </Link>
    </main>
  );
}
