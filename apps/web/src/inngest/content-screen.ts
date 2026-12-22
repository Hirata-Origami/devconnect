import { AllModelsUnavailableError } from "@devconnect/ai";
import { getAi } from "@/server/ai";
import { parseVerdict, screenPrompt } from "@/server/moderation/screen";
import { loadTarget, mayBeMinorsWriting, reportFromAi } from "@/server/moderation/service";
import { contentCreated, inngest } from "./client";

/** AI check of public content by adults. Without a usable model, rules and reports still apply. */
export const contentScreen = inngest.createFunction(
  { id: "content-screen", triggers: [contentCreated], concurrency: { limit: 3 }, retries: 4 },
  async ({ event, step }) => {
    const { type, id } = event.data;
    if (!getAi().availability().fast) return { skipped: "no model configured" };

    const verdict = await step.run("ask", async () => {
      const target = await loadTarget(type, id);
      if (!target || target.hidden) return null;
      if (await mayBeMinorsWriting(type, id, target.subjectId)) return null;
      try {
        const { result } = await getAi().text("fast", {
          ...screenPrompt(target.snapshot),
          temperature: 0,
        });
        return parseVerdict(result.text);
      } catch (error) {
        // Every model is resting: the step's retry comes back later.
        if (error instanceof AllModelsUnavailableError)
          throw new Error("No model available right now");
        throw error;
      }
    });
    if (!verdict || verdict.verdict === "ok") return { verdict: verdict?.verdict ?? "none" };

    await step.run("report", () =>
      reportFromAi(type, id, {
        reason: verdict.reason ?? "other",
        hide: verdict.verdict === "remove",
        note: verdict.note,
      }),
    );
    return { verdict: verdict.verdict };
  },
);
