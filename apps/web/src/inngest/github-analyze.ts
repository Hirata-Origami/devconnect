import { getDb } from "@devconnect/db";
import { NonRetriableError } from "inngest";
import { scoreSkills } from "@/server/github/analysis/score";
import { getGitHubApp, httpStatus } from "@/server/github/app";
import { collectRepo, listInstallationRepos, type CollectedRepo } from "@/server/github/collect";
import { githubAnalyzeRequested, inngest } from "./client";

const CHUNK = 10;

/**
 * Reads a person's repositories through their installation and rebuilds their GitHub
 * skills. Deterministic: only metadata and manifest files are read, and nothing is
 * sent to an AI service, so private code never leaves GitHub and our database.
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
      return { installationId: Number(c.installationId), login: c.login };
    });
    if (!connection) return { skipped: "no active installation" };

    const installationOctokit = () =>
      getGitHubApp().getInstallationOctokit(connection.installationId);
    const guard = async <T>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (error) {
        // Uninstalled or suspended while we ran: retrying can't help.
        const status = httpStatus(error);
        if (status === 401 || status === 403 || status === 404) {
          throw new NonRetriableError(`GitHub access revoked (${status})`, { cause: error });
        }
        throw error;
      }
    };

    const listed = await step.run("list-repos", () =>
      guard(async () => listInstallationRepos(await installationOctokit())),
    );

    const collected: CollectedRepo[] = [];
    for (let i = 0; i < listed.length; i += CHUNK) {
      const chunk = listed.slice(i, i + CHUNK);
      const result = await step.run(`collect-${i / CHUNK}`, () =>
        guard(async () => {
          const octokit = await installationOctokit();
          return Promise.all(chunk.map((repo) => collectRepo(octokit, repo, connection.login)));
        }),
      );
      collected.push(...result);
    }

    const summary = await step.run("save", async () => {
      const skills = scoreSkills(collected);
      const db = getDb();
      const now = new Date();
      await db.$transaction([
        db.gitHubRepo.deleteMany({
          where: { profileId, id: { notIn: collected.map((r) => BigInt(r.id)) } },
        }),
        ...collected.map((r) => {
          const data = {
            profileId,
            fullName: r.fullName,
            private: r.private,
            fork: r.fork,
            archived: r.archived,
            description: r.description,
            topics: r.topics,
            primaryLanguage: r.primaryLanguage,
            languages: r.languages,
            stars: r.stars,
            pushedAt: r.pushedAt ? new Date(r.pushedAt) : null,
            defaultBranch: r.defaultBranch,
            userCommits: r.userCommits,
            totalCommits: r.totalCommits,
            dependencies: r.dependencies,
            analyzedAt: now,
          };
          return db.gitHubRepo.upsert({
            where: { id: BigInt(r.id) },
            create: { id: BigInt(r.id), ...data },
            update: data,
          });
        }),
        db.skill.deleteMany({ where: { profileId, source: "github" } }),
        db.skill.createMany({
          data: skills.map((s) => ({
            profileId,
            name: s.name,
            kind: s.kind,
            band: s.band,
            score: s.score,
            evidence: s.evidence as unknown as object,
            source: "github",
          })),
        }),
        db.gitHubConnection.update({
          where: { profileId },
          data: { analysisStatus: "DONE", analysisError: null, analyzedAt: now },
        }),
      ]);
      return { repos: collected.length, skills: skills.length };
    });

    return summary;
  },
);

export const functions = [githubAnalyze];
