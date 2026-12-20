import "server-only";
import type { Octokit } from "octokit";
import { parseManifest, pickManifests } from "./analysis/manifests";
import type { RepoFacts } from "./analysis/score";
import { httpStatus } from "./app";

/** Repos analyzed per person: the most recently pushed. Keeps one run well inside rate limits. */
export const MAX_REPOS = 60;
const MAX_MANIFEST_BYTES = 200_000;

export interface ListedRepo {
  id: string;
  owner: string;
  name: string;
  fullName: string;
  private: boolean;
  fork: boolean;
  archived: boolean;
  description: string | null;
  topics: string[];
  primaryLanguage: string | null;
  stars: number;
  pushedAt: string | null;
  defaultBranch: string;
}

export interface CollectedRepo extends ListedRepo, RepoFacts {
  /** Set on facts reused from an earlier run: when they were read. */
  readAt?: string;
}

export async function listInstallationRepos(octokit: Octokit): Promise<ListedRepo[]> {
  const repos = await octokit.paginate("GET /installation/repositories", { per_page: 100 });
  return repos
    .map((r): ListedRepo => ({
      id: String(r.id),
      owner: r.owner.login,
      name: r.name,
      fullName: r.full_name,
      private: r.private,
      fork: r.fork,
      archived: r.archived,
      description: r.description,
      topics: r.topics ?? [],
      primaryLanguage: r.language ?? null,
      stars: r.stargazers_count,
      pushedAt: r.pushed_at ?? null,
      defaultBranch: r.default_branch,
    }))
    .sort((a, b) => (b.pushedAt ?? "").localeCompare(a.pushedAt ?? ""))
    .slice(0, MAX_REPOS);
}

/** Total commits matching a query, read from the pagination links of a 1-per-page listing. */
async function countCommits(octokit: Octokit, repo: ListedRepo, author?: string): Promise<number> {
  try {
    const res = await octokit.request("GET /repos/{owner}/{repo}/commits", {
      owner: repo.owner,
      repo: repo.name,
      sha: repo.defaultBranch,
      per_page: 1,
      ...(author ? { author } : {}),
    });
    const last = /[?&]page=(\d+)>;\s*rel="last"/.exec(res.headers.link ?? "");
    return last ? Number(last[1]) : res.data.length;
  } catch (error) {
    if (httpStatus(error) === 409) return 0; // empty repository
    throw error;
  }
}

async function readDependencies(octokit: Octokit, repo: ListedRepo): Promise<string[]> {
  let tree: { path?: string; type?: string; size?: number }[];
  try {
    // One call for the whole tree; manifests in workspace packages count too.
    const res = await octokit.request("GET /repos/{owner}/{repo}/git/trees/{tree_sha}", {
      owner: repo.owner,
      repo: repo.name,
      tree_sha: repo.defaultBranch,
      recursive: "1",
    });
    tree = res.data.tree;
  } catch (error) {
    const status = httpStatus(error);
    if (status === 404 || status === 409) return []; // empty repository
    throw error;
  }

  const manifests = pickManifests(
    tree.map((e) => ({ path: e.path ?? "", type: e.type ?? "", size: e.size })),
    MAX_MANIFEST_BYTES,
  );
  const deps = await Promise.all(
    manifests.map(async ({ path, file }) => {
      const res = await octokit.request("GET /repos/{owner}/{repo}/contents/{path}", {
        owner: repo.owner,
        repo: repo.name,
        path,
        ref: repo.defaultBranch,
        mediaType: { format: "raw" },
      });
      return typeof res.data === "string" ? parseManifest(file, res.data) : [];
    }),
  );
  return [...new Set(deps.flat())];
}

/** Everything the scorer needs about one repo. Reads only metadata and manifest files. */
export async function collectRepo(
  octokit: Octokit,
  repo: ListedRepo,
  login: string,
): Promise<CollectedRepo> {
  const [languages, userCommits, totalCommits, dependencies] = await Promise.all([
    octokit
      .request("GET /repos/{owner}/{repo}/languages", { owner: repo.owner, repo: repo.name })
      .then((r) => r.data as Record<string, number>),
    countCommits(octokit, repo, login),
    countCommits(octokit, repo),
    readDependencies(octokit, repo),
  ]);
  return { ...repo, languages, userCommits, totalCommits, dependencies };
}
