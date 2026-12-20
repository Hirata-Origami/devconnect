import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Not available yet" };

export default function NotEligiblePage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-5 px-6 py-16">
      <h1 className="font-display text-title font-extrabold">
        DevConnect is for people 13 and older
      </h1>
      <p className="text-ink-quiet leading-relaxed">
        We couldn&apos;t create your account, and we haven&apos;t kept any of the details you
        entered. You&apos;re welcome back once you turn 13.
      </p>
      <Link href="/" className="font-semibold underline underline-offset-4">
        Back to the home page
      </Link>
    </main>
  );
}
