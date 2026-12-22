import "server-only";
import type { Profile } from "@devconnect/db";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { ActionError } from "./errors";
import { rateLimit } from "./rate-limit";
import { requireProfile } from "./session";

interface Options<S extends z.ZodType> {
  /** Names the rate limit bucket and appears in logs. */
  name: string;
  schema: S;
  /** Per person. Defaults to 60 a minute. */
  limit?: { max: number; windowSec: number };
}

/**
 * Wraps a server action: signed in and in good standing, rate limited, input validated,
 * and failures turned into something the form can show. Handlers do the authorization
 * by calling services with the acting profile.
 */
export function mutation<S extends z.ZodType>(
  { name, schema, limit = { max: 60, windowSec: 60 } }: Options<S>,
  handler: (me: Profile, input: z.output<S>) => Promise<string | void>,
) {
  return async (_prev: ActionState, formData: FormData): Promise<ActionState> => {
    const { profile } = await requireProfile();
    const values: Record<string, string> = {};
    for (const [key, value] of formData) {
      if (typeof value !== "string" || key.startsWith("$")) continue;
      // Checkboxes that share a name arrive as one comma-separated value.
      values[key] = key in values ? `${values[key]},${value}` : value;
    }
    try {
      const parsed = schema.safeParse(values);
      if (!parsed.success) {
        const fields: Record<string, string> = {};
        for (const issue of parsed.error.issues)
          fields[String(issue.path[0] ?? "form")] ??= issue.message;
        return { fields, error: fields.form ?? "Check the highlighted fields.", values };
      }
      await rateLimit(name, profile.id, limit.max, limit.windowSec);
      const ok = await handler(profile, parsed.data);
      refresh();
      return { ok: ok ?? "Done.", at: Date.now() };
    } catch (error) {
      unstable_rethrow(error); // redirect() and notFound() work by throwing
      if (error instanceof ActionError) return { error: error.message, values };
      console.error(`Action ${name} failed`, error);
      return { error: "Something went wrong on our side. Try again.", values };
    }
  };
}

/** Shared field shapes. */
export const id = z.uuid();
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters.`)
    .transform((v) => (v === "" ? null : v));
/** "React, Figma, react" becomes ["react", "figma"]. */
export const tagList = (max: number) =>
  z.string().transform((v) =>
    [
      ...new Set(
        v
          .split(",")
          .map((t) => t.trim().toLowerCase().replace(/\s+/g, " "))
          .filter((t) => t.length > 0 && t.length <= 40),
      ),
    ].slice(0, max),
  );
export const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || (URL.canParse(v) && new URL(v).protocol === "https:"), {
    message: "Use a full link starting with https://.",
  });
