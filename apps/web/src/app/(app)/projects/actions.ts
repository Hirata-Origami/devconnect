"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { id, mutation, optionalText } from "@/server/mutation";
import { newProjectSchema, projectSchema, seatSchema } from "@/server/projects/schema";
import * as projects from "@/server/projects/service";

const hourly = (max: number) => ({ max, windowSec: 3600 });

export const createProject = mutation(
  { name: "project.create", schema: newProjectSchema, limit: hourly(10) },
  async (me, input) => {
    const project = await projects.createProject(me, input);
    redirect(`/projects/${project.slug}`);
  },
);

export const updateProject = mutation(
  { name: "project.update", schema: projectSchema.extend({ projectId: id }) },
  async (me, { projectId, ...input }) => {
    const project = await projects.updateProject(me, projectId, input);
    redirect(`/projects/${project.slug}`);
  },
);

export const setProjectStatus = mutation(
  {
    name: "project.status",
    schema: z.object({ projectId: id, status: z.enum(["ACTIVE", "SHIPPED", "ARCHIVED"]) }),
  },
  async (me, { projectId, status }) => {
    await projects.setProjectStatus(me, projectId, status);
  },
);

export const addSeat = mutation(
  { name: "seat.add", schema: seatSchema.extend({ projectId: id }) },
  async (me, { projectId, ...seat }) => {
    await projects.addSeat(me, projectId, seat);
    return "Seat opened.";
  },
);

export const removeSeat = mutation(
  { name: "seat.remove", schema: z.object({ seatId: id }) },
  (me, { seatId }) => projects.removeSeat(me, seatId),
);

export const askToJoin = mutation(
  {
    name: "seat.apply",
    schema: z.object({ seatId: id, message: optionalText(600) }),
    limit: hourly(20),
  },
  async (me, { seatId, message }) => {
    await projects.applyForSeat(me, seatId, message);
    return "Asked to join. You'll hear back here.";
  },
);

export const inviteToSeat = mutation(
  {
    name: "seat.invite",
    schema: z.object({
      seatId: id,
      handle: z.string().trim().min(1, "Whose handle?").max(40),
      message: optionalText(600).default(null),
    }),
    limit: hourly(30),
  },
  async (me, { seatId, handle, message }) => {
    await projects.inviteToSeat(me, seatId, handle, message);
    return "Invited.";
  },
);

export const decideRequest = mutation(
  { name: "seat.decide", schema: z.object({ requestId: id, accept: z.enum(["yes", "no"]) }) },
  (me, { requestId, accept }) => projects.decideRequest(me, requestId, accept === "yes"),
);

export const withdrawRequest = mutation(
  { name: "seat.withdraw", schema: z.object({ requestId: id }) },
  (me, { requestId }) => projects.withdrawRequest(me, requestId),
);

export const endMembership = mutation(
  { name: "team.end", schema: z.object({ projectId: id, profileId: id }) },
  (me, { projectId, profileId }) => projects.endMembership(me, projectId, profileId),
);

export const setMemberRole = mutation(
  {
    name: "team.role",
    schema: z.object({ projectId: id, profileId: id, role: z.enum(["MAINTAINER", "MEMBER"]) }),
  },
  (me, { projectId, profileId, role }) => projects.setMemberRole(me, projectId, profileId, role),
);

export const createTask = mutation(
  {
    name: "task.create",
    schema: z.object({
      projectId: id,
      title: z.string().trim().min(1, "Write the task.").max(200),
    }),
  },
  (me, { projectId, title }) => projects.createTask(me, projectId, title),
);

export const updateTask = mutation(
  {
    name: "task.update",
    schema: z.object({
      taskId: id,
      status: z.enum(["TODO", "DOING", "DONE"]).optional(),
      assigneeId: z
        .union([id, z.literal("")])
        .optional()
        .transform((v) => (v === "" ? null : v)),
    }),
    limit: { max: 120, windowSec: 60 },
  },
  (me, { taskId, ...change }) => projects.updateTask(me, taskId, change),
);

export const deleteTask = mutation(
  { name: "task.delete", schema: z.object({ taskId: id }) },
  (me, { taskId }) => projects.deleteTask(me, taskId),
);
