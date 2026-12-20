"use server";

import { getDb } from "@devconnect/db";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { decideAge } from "@/server/age";
import { onboardingSchema } from "@/server/onboarding-schema";
import { requireUser } from "@/server/session";

export type OnboardingState = {
  errors?: Partial<
    Record<"handle" | "displayName" | "headline" | "birthDate" | "roles" | "form", string>
  >;
  values?: Record<string, string>;
};

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export async function completeOnboarding(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const user = await requireUser();
  const values = Object.fromEntries(
    ["handle", "displayName", "headline", "birthDate", "roles"].map((k) => [
      k,
      String(formData.get(k) ?? ""),
    ]),
  );

  const parsed = onboardingSchema.safeParse(values);
  if (!parsed.success) {
    const errors: OnboardingState["errors"] = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]) as keyof NonNullable<OnboardingState["errors"]>;
      errors[key] ??= issue.message;
    }
    return { errors, values };
  }

  const data = parsed.data;
  const age = decideAge(data.birthDate);

  if (age === "BLOCKED") {
    // Under 13: keep nothing. Deleting the auth user also removes any profile (DB trigger).
    const supabase = await createClient();
    await supabase.auth.signOut();
    const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
    if (error)
      console.error("Failed to delete under-13 account", { userId: user.id, error: error.message });
    redirect("/not-eligible");
  }

  try {
    await getDb().profile.create({
      data: {
        id: user.id,
        handle: data.handle,
        displayName: data.displayName,
        headline: data.headline,
        roles: data.roles,
        birthDate: data.birthDate,
        ageBand: age,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const existing = await getDb().profile.findUnique({
        where: { id: user.id },
        select: { id: true },
      });
      if (existing) redirect("/home");
      return { errors: { handle: "That handle is taken. Try another." }, values };
    }
    throw error;
  }

  redirect("/home");
}
