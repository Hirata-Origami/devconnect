"use server";

import { getDb } from "@devconnect/db";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { ActionError } from "@/server/errors";
import { getGitHubApp } from "@/server/github/app";
import { screenText } from "@/server/moderation/rules";
import { mutation, optionalText, optionalUrl, tagList } from "@/server/mutation";
import { isPushEndpoint } from "@/server/push";

const checkbox = z
  .literal("on")
  .optional()
  .transform((v) => v === "on");

export const updateProfile = mutation(
  {
    name: "profile.update",
    schema: z.object({
      displayName: z
        .string()
        .trim()
        .min(1, "Enter your name.")
        .max(60, "Keep it under 60 characters."),
      headline: optionalText(120),
      bio: optionalText(2000),
      roles: tagList(5).refine((r) => r.length > 0, "Add at least one role."),
      tags: tagList(20),
      availability: z.enum(["LOOKING", "OPEN", "BUSY"]),
      hoursPerWeek: z
        .union([
          z.literal(""),
          z.coerce.number().int().min(1, "At least 1.").max(80, "At most 80."),
        ])
        .transform((v) => (v === "" ? null : v)),
      location: optionalText(80),
      timezone: z
        .string()
        .trim()
        .transform((v) => v || null)
        .refine((v) => v === null || isTimeZone(v), "Use a time zone name like Europe/Berlin."),
      websiteUrl: optionalUrl,
      githubPhoto: checkbox,
    }),
  },
  async (me, { githubPhoto, ...input }) => {
    screenText(
      input.displayName,
      input.headline,
      input.bio,
      input.location,
      ...input.roles,
      ...input.tags,
    );
    let avatarUrl: string | null = null;
    // Photos of minors aren't shown.
    if (githubPhoto && me.ageBand === "ADULT") {
      const github = await getDb().gitHubConnection.findUnique({ where: { profileId: me.id } });
      if (github)
        avatarUrl = `https://avatars.githubusercontent.com/u/${github.githubUserId}?s=160`;
    }
    await getDb().profile.update({ where: { id: me.id }, data: { ...input, avatarUrl } });
    return "Profile saved.";
  },
);

function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

export const updatePreferences = mutation(
  { name: "preferences.update", schema: z.object({ followOnly: checkbox, emailDigest: checkbox }) },
  async (me, input) => {
    await getDb().profile.update({ where: { id: me.id }, data: input });
    return "Saved.";
  },
);

export const savePushSubscription = mutation(
  {
    name: "push.subscribe",
    schema: z.object({
      endpoint: z
        .string()
        .max(1000)
        .refine(isPushEndpoint, "This browser's push service isn't supported."),
      p256dh: z.string().min(1).max(200),
      auth: z.string().min(1).max(100),
    }),
  },
  async (me, input) => {
    // The endpoint belongs to the browser: whoever signed in there last gets its pushes.
    await getDb().pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      create: { ...input, profileId: me.id },
      update: { ...input, profileId: me.id },
    });
  },
);

export const removePushSubscription = mutation(
  { name: "push.unsubscribe", schema: z.object({ endpoint: z.string().max(1000) }) },
  async (me, { endpoint }) => {
    await getDb().pushSubscription.deleteMany({ where: { endpoint, profileId: me.id } });
  },
);

export const deleteAccount = mutation(
  { name: "account.delete", schema: z.object({ handle: z.string().trim().toLowerCase() }) },
  async (me, { handle }) => {
    if (handle !== me.handle) throw new ActionError(`Type ${me.handle} to confirm.`);
    const github = await getDb().gitHubConnection.findUnique({ where: { profileId: me.id } });
    if (github?.installationId) {
      try {
        await getGitHubApp().octokit.request("DELETE /app/installations/{installation_id}", {
          installation_id: Number(github.installationId),
        });
      } catch (error) {
        console.error("Could not remove the GitHub installation", String(error));
      }
    }
    // The profile and everything attached to it go with the auth user (database trigger).
    const { error } = await createAdminClient().auth.admin.deleteUser(me.id);
    if (error) throw error;
    await (await createClient()).auth.signOut({ scope: "local" });
    redirect("/");
  },
);
