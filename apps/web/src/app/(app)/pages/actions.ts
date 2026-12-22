"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { id, mutation, optionalUrl } from "@/server/mutation";
import * as people from "@/server/people/service";

const page = z.object({
  name: z.string().trim().min(2, "Name the Page.").max(60),
  about: z
    .string()
    .trim()
    .min(10, "Say what it's about.")
    .max(2000, "Keep it under 2000 characters."),
  websiteUrl: optionalUrl,
});

export const createPage = mutation(
  { name: "page.create", schema: page, limit: { max: 5, windowSec: 3600 } },
  async (me, input) => {
    redirect(`/pages/${(await people.createPage(me, input)).slug}`);
  },
);
export const updatePage = mutation(
  { name: "page.update", schema: page.extend({ pageId: id }) },
  async (me, { pageId, ...input }) => {
    await people.updatePage(me, pageId, input);
    return "Saved.";
  },
);
