import "server-only";
import { getDb } from "@devconnect/db";
import { scoreSkills } from "./analysis/score";
import type { StoredRepo } from "./analysis/plan";
import type { CollectedRepo } from "./collect";

/** Stored repo facts in the shape the collector produces, for incremental runs. */
export async function loadStoredRepos(profileId: string): Promise<StoredRepo[]> {
  const rows = await getDb().gitHubRepo.findMany({ where: { profileId } });
  return rows.map((r) => {
    const [owner = "", name = ""] = r.fullName.split("/");
    return {
      id: String(r.id),
      owner,
      name,
      fullName: r.fullName,
      private: r.private,
      fork: r.fork,
      archived: r.archived,
      description: r.description,
      topics: r.topics,
      primaryLanguage: r.primaryLanguage,
      stars: r.stars,
      pushedAt: r.pushedAt?.toISOString() ?? null,
      defaultBranch: r.defaultBranch,
      languages: (r.languages ?? {}) as Record<string, number>,
      userCommits: r.userCommits,
      totalCommits: r.totalCommits,
      dependencies: r.dependencies,
      analyzedAt: r.analyzedAt.toISOString(),
    };
  });
}

/**
 * Replaces the profile's repos and GitHub skills in one transaction, so readers
 * never see a half-written result. `freshIds` are the repos read in this run.
 */
export async function saveAnalysis(
  profileId: string,
  repos: CollectedRepo[],
  freshIds: Set<string>,
  now: Date = new Date(),
): Promise<{ repos: number; skills: number }> {
  const skills = scoreSkills(repos, now);
  const db = getDb();
  await db.$transaction([
    db.gitHubRepo.deleteMany({
      where: { profileId, id: { notIn: repos.map((r) => BigInt(r.id)) } },
    }),
    ...repos.map((r) => {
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
        // Reused repos keep their old read time, so they're re-read once they change.
        ...(freshIds.has(r.id) ? { analyzedAt: now } : {}),
      };
      return db.gitHubRepo.upsert({
        where: { id: BigInt(r.id) },
        create: { id: BigInt(r.id), ...data, analyzedAt: now },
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
  return { repos: repos.length, skills: skills.length };
}
