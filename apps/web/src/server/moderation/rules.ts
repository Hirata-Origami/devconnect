import { ActionError } from "../errors";

/**
 * The first line of moderation: instant, runs on everything people write (chat included)
 * and sends nothing anywhere. It only refuses what is never acceptable; judgement calls
 * go to reports and moderators.
 */
const RULES: { reason: string; pattern: RegExp }[] = [
  {
    reason: "That reads as a threat or an encouragement to self-harm. It can't be posted.",
    pattern: /\b(kill (yo)?urself|kys|i('| wi)ll (kill|murder|rape) (you|u))\b/i,
  },
  {
    reason: "Slurs aren't allowed here.",
    pattern: /\b(n[i1]gg(er|a)s?|f[a@]gg?[o0]ts?|k[i1]kes?|tr[a@]nn(y|ies)|ch[i1]nks?)\b/i,
  },
  {
    reason: "Sexual content involving minors is never allowed and is reported.",
    pattern:
      /\b(child|kid|minor|teen|underage|preteen)\w*\s+(porn|nudes?|sex)\b|\b(send|trade|share)\s+(me\s+)?(your\s+)?nudes?\b/i,
  },
  {
    reason: "That looks like a secret key or password. Remove it before posting.",
    pattern:
      /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{20,}|\bAKIA[0-9A-Z]{16}\b|\bsk-[A-Za-z0-9_-]{24,}|\bsb_secret_[A-Za-z0-9_]{16,}/,
  },
];

export function findRuleViolation(text: string): string | null {
  // Zero-width characters and accents are the usual way around a word list.
  const plain = text.normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, "");
  return RULES.find((r) => r.pattern.test(plain))?.reason ?? null;
}

/** Throws a message for the author if any of the texts breaks a rule. */
export function screenText(...texts: (string | null | undefined)[]): void {
  for (const text of texts) {
    const reason = text ? findRuleViolation(text) : null;
    if (reason) throw new ActionError(reason);
  }
}
