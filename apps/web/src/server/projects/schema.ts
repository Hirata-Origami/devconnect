import { z } from "zod";
import { COMPENSATION, STAGE, WORK_MODE, keysOf } from "./labels";

const tags = (max: number) =>
  z.string().transform((v) =>
    [
      ...new Set(
        v
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter((t) => t && t.length <= 40),
      ),
    ].slice(0, max),
  );
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters.`)
    .default("")
    .transform((v) => (v === "" ? null : v));

export const seatSchema = z.object({
  role: z.string().trim().toLowerCase().min(2, "Name the role.").max(40),
  skills: tags(8).default([]),
  detail: optional(140),
});

export const projectSchema = z.object({
  title: z.string().trim().min(3, "Give it a name of at least 3 characters.").max(80),
  pitch: z.string().trim().min(10, "Say what it is in one line.").max(160),
  description: z
    .string()
    .trim()
    .min(30, "Tell people what you're building and why. A few sentences is enough.")
    .max(6000),
  stack: tags(15),
  stage: z.enum(keysOf(STAGE)),
  compensation: z.enum(keysOf(COMPENSATION)),
  workMode: z.enum(keysOf(WORK_MODE)),
  location: optional(80),
  hoursPerWeek: z
    .string()
    .default("")
    .transform((v) => (v.trim() === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 60), "Use 1 to 60 hours."),
  repoUrl: optional(200).refine(
    (v) =>
      v === null || /^https:\/\/(github|gitlab|codeberg)\.(com|org)\/[\w.-]+\/[\w.-]+\/?$/.test(v),
    "Use a link like https://github.com/you/project.",
  ),
});

export const newProjectSchema = projectSchema.extend({
  myRole: z.string().trim().min(2, "Say what you do on it.").max(40),
  seats: z
    .string()
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Those seats couldn't be read. Try again." });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(seatSchema)
        .min(1, "Add at least one open seat.")
        .max(12, "Twelve open seats is the limit."),
    ),
});

export type ProjectInput = z.output<typeof projectSchema>;
export type NewProjectInput = z.output<typeof newProjectSchema>;
export type SeatInput = z.output<typeof seatSchema>;

export function slugify(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50)
    .replace(/-$/, "");
  return slug.length >= 3 && slug !== "new" ? slug : `project-${slug || "x"}`;
}
