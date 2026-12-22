import "server-only";
import { getDb, type Profile } from "@devconnect/db";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface SessionUser {
  id: string;
  email: string | null;
}

/** The signed-in user from a verified JWT, or null. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims.sub) return null;
  return { id: data.claims.sub, email: (data.claims.email as string | undefined) ?? null };
});

/** Signed in, or sent to /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export function isLockedOut(
  p: Pick<Profile, "accountStatus" | "suspendedUntil">,
  now: Date = new Date(),
): boolean {
  if (p.accountStatus === "BANNED") return true;
  return p.accountStatus === "SUSPENDED" && (!p.suspendedUntil || p.suspendedUntil > now);
}

const loadProfile = cache((id: string) => getDb().profile.findUnique({ where: { id } }));

/**
 * Signed in, onboarded and in good standing, or sent where they need to go next. Pages,
 * actions and route handlers all pass through here, so a ban stops every one of them.
 */
export async function requireProfile(): Promise<{ user: SessionUser; profile: Profile }> {
  const user = await requireUser();
  const profile = await loadProfile(user.id);
  if (!profile) redirect("/onboarding");
  if (isLockedOut(profile)) redirect("/suspended");
  return { user, profile };
}

export const isStaff = (p: Pick<Profile, "platformRole">) => p.platformRole !== "MEMBER";
