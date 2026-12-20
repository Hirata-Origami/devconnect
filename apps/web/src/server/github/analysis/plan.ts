import type { CollectedRepo, ListedRepo } from "../collect";

export interface StoredRepo extends CollectedRepo {
  /** When we last read this repo's facts. */
  analyzedAt: string;
}

/**
 * Which repos to read from GitHub this run. A full read re-reads everything; otherwise
 * only repos that are new, or pushed since we last read them, cost API calls. Stored
 * facts are reused for the rest, with the listing's fresh metadata (name, visibility).
 */
export function planCollection(
  listed: ListedRepo[],
  stored: StoredRepo[],
  full: boolean,
): { toCollect: ListedRepo[]; reused: CollectedRepo[] } {
  if (full) return { toCollect: listed, reused: [] };
  const byId = new Map(stored.map((r) => [r.id, r]));
  const toCollect: ListedRepo[] = [];
  const reused: CollectedRepo[] = [];
  for (const repo of listed) {
    const prev = byId.get(repo.id);
    const changed =
      !prev ||
      prev.defaultBranch !== repo.defaultBranch ||
      (repo.pushedAt !== null && repo.pushedAt > prev.analyzedAt);
    if (changed) {
      toCollect.push(repo);
    } else {
      const { analyzedAt, ...facts } = prev;
      // readAt keeps the old read time, so the repo is read again once it changes.
      reused.push({ ...facts, ...repo, readAt: analyzedAt });
    }
  }
  return { toCollect, reused };
}
