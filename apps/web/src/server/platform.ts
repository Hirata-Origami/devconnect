/**
 * One switch for who the platform is for. Google's Gemini API terms forbid using it in an
 * app "likely to be accessed by individuals under the age of 18", so Google models only
 * run when ADULTS_ONLY=true, which also raises the minimum age to 18.
 */
export function isAdultsOnly(env: Record<string, string | undefined> = process.env): boolean {
  return env.ADULTS_ONLY === "true";
}

export function allowedProvider(provider: string, adultsOnly: boolean): boolean {
  return provider !== "google" || adultsOnly;
}
