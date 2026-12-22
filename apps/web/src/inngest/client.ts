import { eventType, Inngest } from "inngest";
import { z } from "zod";

/**
 * Background jobs. Locally, run the Inngest dev server (`pnpm dev:jobs`) and set
 * INNGEST_DEV=1; in production the client uses INNGEST_EVENT_KEY / INNGEST_SIGNING_KEY.
 */
export const inngest = new Inngest({ id: "devconnect" });

export const githubAnalyzeRequested = eventType("github/analyze.requested", {
  schema: z.object({
    profileId: z.string().uuid(),
    reason: z.string(),
    // Read every repo again (install, "Read again"), not only those pushed since the last read.
    full: z.boolean(),
  }),
});

/** Public content was written by an adult and should get the AI check. */
export const contentCreated = eventType("content/created", {
  schema: z.object({ type: z.enum(["POST", "COMMENT", "PROJECT", "PAGE"]), id: z.string().uuid() }),
});
