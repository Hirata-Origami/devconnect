import { z } from "zod";

export const HANDLE_PATTERN = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){2,29}$/;

/** Handles that would collide with routes or mislead people. */
const RESERVED_HANDLES = new Set([
  "admin",
  "administrator",
  "api",
  "app",
  "auth",
  "devconnect",
  "help",
  "home",
  "login",
  "logout",
  "me",
  "moderator",
  "new",
  "onboarding",
  "privacy",
  "projects",
  "root",
  "settings",
  "signup",
  "support",
  "system",
  "terms",
  "u",
]);

const MAX_ROLES = 5;

export const onboardingSchema = z.object({
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      HANDLE_PATTERN,
      "Use 3 to 30 lowercase letters, numbers or single hyphens, starting and ending with a letter or number.",
    )
    .refine((h) => !RESERVED_HANDLES.has(h), "That handle is reserved. Try another."),
  displayName: z.string().trim().min(1, "Enter your name.").max(60, "Keep it under 60 characters."),
  headline: z
    .string()
    .trim()
    .max(120, "Keep it under 120 characters.")
    .transform((v) => (v === "" ? null : v)),
  birthDate: z.iso
    .date("Enter your date of birth.")
    .transform((v) => new Date(`${v}T00:00:00Z`))
    .refine((d) => d.getUTCFullYear() >= 1900 && d <= new Date(), "Check your date of birth."),
  roles: z
    .string()
    .transform((v) =>
      [
        ...new Set(
          v
            .split(",")
            .map((r) => r.trim().toLowerCase())
            .filter(Boolean),
        ),
      ].slice(0, MAX_ROLES),
    )
    .refine((r) => r.length > 0, "Add at least one role, such as frontend or product design.")
    .refine((r) => r.every((x) => x.length <= 40), "Keep each role under 40 characters."),
});

export type OnboardingInput = z.input<typeof onboardingSchema>;
export type OnboardingData = z.output<typeof onboardingSchema>;
