import { getDb } from "@devconnect/db";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/auth/actions";
import { button, title } from "@/components/ui";
import { shortDate } from "@/lib/time";
import { isLockedOut, requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Account locked" };

async function Notice() {
  const user = await requireUser();
  const profile = await getDb().profile.findUnique({
    where: { id: user.id },
    select: { accountStatus: true, suspendedUntil: true },
  });
  if (!profile || !isLockedOut(profile)) redirect("/home");
  const banned = profile.accountStatus === "BANNED";
  return (
    <>
      <h1 className={title}>{banned ? "Your account is banned" : "Your account is suspended"}</h1>
      <p className="text-ink-quiet leading-relaxed">
        {banned
          ? "A moderator closed this account for breaking the community rules."
          : `A moderator found something that breaks the community rules. You can come back ${
              profile.suspendedUntil
                ? `on ${shortDate(profile.suspendedUntil)}`
                : "once it's been reviewed"
            }.`}
      </p>
      <Link href="/rules" className="font-semibold underline underline-offset-4">
        Read the community rules
      </Link>
      <form action={signOut}>
        <button type="submit" className={button.secondary}>
          Sign out
        </button>
      </form>
    </>
  );
}

export default function SuspendedPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-5 px-6 py-16">
      <Suspense fallback={<p className="text-ink-quiet">Loading...</p>}>
        <Notice />
      </Suspense>
    </main>
  );
}
