"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons";
import * as feed from "@/server/feed/service";
import { report } from "@/server/moderation/service";
import { id, mutation, optionalText } from "@/server/mutation";
import { endorse, reviewTeammate } from "@/server/people/reputation";
import * as people from "@/server/people/service";

const hourly = (max: number) => ({ max, windowSec: 3600 });
const person = z.object({ profileId: id });
const onOff = z.enum(["yes", "no"]).transform((v) => v === "yes");
const optionalId = z
  .union([id, z.literal("")])
  .default("")
  .transform((v) => v || null);

// --- People ---------------------------------------------------------------

export const connect = mutation(
  {
    name: "connect",
    schema: person.extend({ note: optionalText(300).default(null) }),
    limit: hourly(40),
  },
  (me, { profileId, note }) => people.connect(me, profileId, note),
);
export const answerConnection = mutation(
  { name: "connect.answer", schema: person.extend({ accept: onOff }) },
  (me, { profileId, accept }) => people.respondToConnection(me, profileId, accept),
);
export const disconnect = mutation({ name: "connect.end", schema: person }, (me, { profileId }) =>
  people.disconnect(me, profileId),
);
export const setFollow = mutation(
  { name: "follow", schema: person.extend({ on: onOff }) },
  (me, { profileId, on }) => people.setFollow(me, profileId, on),
);
export const setBlock = mutation(
  { name: "block", schema: person.extend({ on: onOff }) },
  (me, { profileId, on }) => people.setBlock(me, profileId, on),
);
export const setVouch = mutation(
  { name: "vouch", schema: person.extend({ skill: z.string().min(1).max(60), on: onOff }) },
  (me, { profileId, skill, on }) => endorse(me, profileId, skill, on),
);
export const writeReview = mutation(
  {
    name: "review",
    schema: z.object({
      projectId: id,
      toId: id,
      wouldBuildAgain: z.enum(["yes", "no"], "Pick one.").transform((v) => v === "yes"),
      body: z
        .string()
        .trim()
        .min(20, "Write at least a sentence.")
        .max(1000, "Keep it under 1000 characters."),
    }),
    limit: hourly(20),
  },
  async (me, input) => {
    await reviewTeammate(me, input);
    return "Review saved.";
  },
);

// --- Pages ----------------------------------------------------------------

export const setPageFollow = mutation(
  { name: "page.follow", schema: z.object({ pageId: id, on: onOff }) },
  (me, { pageId, on }) => people.setPageFollow(me, pageId, on),
);

// --- Feed -----------------------------------------------------------------

export const createPost = mutation(
  {
    name: "post.create",
    schema: z.object({
      body: z
        .string()
        .trim()
        .min(1, "Write something first.")
        .max(3000, "Keep it under 3000 characters."),
      projectId: optionalId,
      pageId: optionalId,
    }),
    limit: hourly(20),
  },
  async (me, input) => {
    await feed.createPost(me, input);
    return "Posted.";
  },
);
export const deletePost = mutation(
  { name: "post.delete", schema: z.object({ postId: id, leave: z.string().optional() }) },
  async (me, { postId, leave }) => {
    await feed.deletePost(me, postId);
    if (leave) redirect("/home");
  },
);
export const setCheer = mutation(
  { name: "post.cheer", schema: z.object({ postId: id, on: onOff }) },
  (me, { postId, on }) => feed.setCheer(me, postId, on),
);
export const addComment = mutation(
  {
    name: "comment.create",
    schema: z.object({
      postId: id,
      body: z
        .string()
        .trim()
        .min(1, "Write something first.")
        .max(1500, "Keep it under 1500 characters."),
    }),
    limit: hourly(60),
  },
  (me, { postId, body }) => feed.addComment(me, postId, body),
);
export const deleteComment = mutation(
  { name: "comment.delete", schema: z.object({ commentId: id }) },
  (me, { commentId }) => feed.deleteComment(me, commentId),
);

// --- Safety ---------------------------------------------------------------

export const reportContent = mutation(
  {
    name: "report",
    schema: z.object({
      type: z.enum(["PROFILE", "PROJECT", "PAGE", "POST", "COMMENT", "REVIEW", "MESSAGE"]),
      id,
      reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]),
      detail: optionalText(500),
    }),
    limit: hourly(20),
  },
  async (me, input) => {
    await report(me, input);
    return "Reported. A moderator will look at it.";
  },
);
