import { getDb } from "@devconnect/db";
import { NonRetriableError, RetryAfterError } from "inngest";
import { planCollection } from "@/server/github/analysis/plan";
import { getGitHubApp } from "@/server/github/app";
import {
  collectRepo,
  listInstallationRepos,
  type CollectedRepo,
  type ListedRepo,
} from "@/server/github/collect";
import { classifyGitHubError, type GitHubPhase } from "@/server/github/failure";
import { loadStoredRepos, saveAnalysis } from "@/server/github/save";
import { githubAnalyzeRequested, inngest } from "./client";

/** Repos per step: each step is one short request to our server. */
const CHUNK = 10;
/** Repos read at once inside a step. Each makes 4 to 16 requests; GitHub dislikes bursts. */
const PARALLEL_REPOS = 3;

/** Turns a GitHub failure into the right Inngest outcome (or null: skip this repo). */
function rethrow(error: unknown, phase: GitHubPhase): null {
  const failure = classifyGitHubError(error, phase);
  switch (failure.kind) {
    case "skip_repo":
      return null;
    case "rate_limited":
      throw new RetryAfterError("GitHub rate limit", failure.retryAt, { cause: error });
    case "revoked":
      throw new NonRetriableError("GitHub access revoked", { cause: error });
    case "retry":
      throw error;
  }
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/**
 * Reads a person's repositories through their installation and rebuilds their GitHub
 * skills. Deterministic: only metadata and manifest files are read, and nothing is
 * sent to an AI service, so private code never leaves GitHub and our database.
 * Pushes re-read only the repos that changed; installs and "Read again" read all.
 */
export const githubAnalyze = inngest.createFunction(
  {
    id: "github-analyze",
    triggers: [githubAnalyzeRequested],
    // A burst of pushes becomes one run; a busy account still gets analyzed every few minutes.
    debounce: { key: "event.data.profileId", period: "20s", timeout: "5m" },
    concurrency: { key: "event.data.profileId", limit: 1 },
    retries: 3,
    onFailure: async ({ event }) => {
      const profileId = (event.data.event.data as { profileId?: string }).profileId;
      if (!profileId) return;
      await getDb().gitHubConnection.updateMany({
        where: { profileId },
        data: {
          analysisStatus: "FAILED",
          analysisError: "We couldn't read your repositories. Try again in a few minutes.",
        },
      });
    },
  },
  async ({ event, step }) => {
    const { profileId } = event.data;

    const connection = await step.run("load-connection", async () => {
      const c = await getDb().gitHubConnection.findUnique({ where: { profileId } });
      if (!c?.installationId || c.suspendedAt) return null;
      await getDb().gitHubConnection.update({
        where: { profileId },
        data: { analysisStatus: "RUNNING", analysisError: null },
      });
      return {
        installationId: Number(c.installationId),
        login: c.login,
        // Debounce keeps only the latest event, so never-analyzed accounts always get a full read.
        full: event.data.full || c.analyzedAt === null,
      };
    });
    if (!connection) return { skipped: "no active installation" };

    const installationOctokit = async () => {
      try {
        return await getGitHubApp().getInstallationOctokit(connection.installationId);
      } catch (error) {
        throw rethrow(error, "auth");
      }
    };

    const plan = await step.run("plan", async () => {
      let listed: ListedRepo[];
      try {
        listed = await listInstallationRepos(await installationOctokit());
      } catch (error) {
        throw rethrow(error, "list");
      }
      return planCollection(listed, await loadStoredRepos(profileId), connection.full);
    });

    const collected: CollectedRepo[] = [...plan.reused];
    const freshIds: string[] = [];
    for (let i = 0; i < plan.toCollect.length; i += CHUNK) {
      const chunk = plan.toCollect.slice(i, i + CHUNK);
      const result = await step.run(`collect-${i / CHUNK}`, async () => {
        const octokit = await installationOctokit();
        const repos = await mapLimit(chunk, PARALLEL_REPOS, async (repo) => {
          try {
            return await collectRepo(octokit, repo, connection.login);
          } catch (error) {
            return rethrow(error, "repo"); // null: deleted or blocked mid-run, leave it out
          }
        });
        return repos.filter((r): r is CollectedRepo => r !== null);
      });
      collected.push(...result);
      freshIds.push(...result.map((r) => r.id));
    }

    return step.run("save", () => saveAnalysis(profileId, collected, new Set(freshIds)));
  },
);

export const functions = [githubAnalyze];
