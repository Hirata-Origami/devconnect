export type AgeDecision = "BLOCKED" | "TEEN" | "ADULT";

/** Minimum age to hold an account (COPPA; also required by Google's and GitHub's terms). */
export const MIN_AGE = 13;
export const ADULT_AGE = 18;

/** Whole years between `birthDate` and `today`, both treated as calendar dates (UTC). */
export function ageOn(birthDate: Date, today: Date): number {
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birthDate.getUTCMonth() ||
    (today.getUTCMonth() === birthDate.getUTCMonth() &&
      today.getUTCDate() < birthDate.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function decideAge(
  birthDate: Date,
  today: Date = new Date(),
  minAge: number = MIN_AGE,
): AgeDecision {
  const age = ageOn(birthDate, today);
  if (age < minAge) return "BLOCKED";
  return age < ADULT_AGE ? "TEEN" : "ADULT";
}
