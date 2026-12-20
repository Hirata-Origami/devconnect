import "server-only";
import { getDb, type GitHubConnection } from "@devconnect/db";
import type { User } from "@supabase/supabase-js";
import { githubAnalyzeRequested, inngest } from "@/inngest/client";
import { getGitHubApp, httpStatus } from "./app";
import { checkInstallationOwner, type InstallationAccount } from "./ownership";

/** The GitHub account a Supabase user signed in with or linked (verified by GitHub OAuth). */
export function githubIdentity(user: User): { githubUserId: bigint; login: string } | null {
  const identity = user.identities?.find((i) => i.provider === "github");
  if (!identity) return null;
  const data = identity.identity_data ?? {};
  const rawId = (data.provider_id as string | undefined) ?? identity.id;
  const login =
    (data.user_name as string | undefined) ?? (data.preferred_username as string | undefined);
  if (!rawId || !/^\d+$/.test(rawId) || !login) return null;
  return { githubUserId: BigInt(rawId), login };
}

export async function requestAnalysis(
  profileId: string,
  reason: string,
  full = false,
): Promise<void> {
  await getDb().gitHubConnection.update({
    where: { profileId },
    data: { analysisStatus: "QUEUED", analysisError: null },
  });
  try {
    await inngest.send(githubAnalyzeRequested.create({ profileId, reason, full }));
  } catch (error) {
    console.error("Could not queue GitHub analysis", { profileId, error: String(error) });
    await getDb().gitHubConnection.update({
      where: { profileId },
      data: {
        analysisStatus: "FAILED",
        analysisError: "We couldn't start reading your repositories. Try again.",
      },
    });
  }
}

/** Binds an installation to a profile only if GitHub says it belongs to that profile's account. */
export async function bindInstallation(
  connection: Pick<GitHubConnection, "profileId" | "githubUserId" | "installationId">,
  installation: InstallationAccount,
): Promise<ReturnType<typeof checkInstallationOwner>> {
  const check = checkInstallationOwner(installation, connection.githubUserId);
  if (!check.ok) return check;
  const changed = connection.installationId !== BigInt(installation.id);
  await getDb().gitHubConnection.update({
    where: { profileId: connection.profileId },
    data: { installationId: BigInt(installation.id), installedAt: new Date(), suspendedAt: null },
  });
  if (changed) await requestAnalysis(connection.profileId, "installed", true);
  return check;
}

/** Removes everything learned from GitHub (uninstall, suspension, or the user's request). */
export async function clearGitHubData(profileId: string, keepInstallation: boolean): Promise<void> {
  const db = getDb();
  await db.$transaction([
    db.gitHubRepo.deleteMany({ where: { profileId } }),
    db.skill.deleteMany({ where: { profileId, source: "github" } }),
    db.gitHubConnection.update({
      where: { profileId },
      data: {
        analysisStatus: "IDLE",
        analysisError: null,
        analyzedAt: null,
        ...(keepInstallation
          ? { suspendedAt: new Date() }
          : { installationId: null, installedAt: null, suspendedAt: null }),
      },
    }),
  ]);
}

/**
 * Keeps the profile's GitHub connection in step with their linked identity, and picks up
 * an installation made before they linked (or while the webhook was unreachable).
 */
export async function syncGitHubConnection(
  profileId: string,
  user: User,
): Promise<GitHubConnection | null> {
  const identity = githubIdentity(user);
  const db = getDb();
  if (!identity) return db.gitHubConnection.findUnique({ where: { profileId } });

  let connection = await db.gitHubConnection.upsert({
    where: { profileId },
    create: { profileId, githubUserId: identity.githubUserId, login: identity.login },
    update: { githubUserId: identity.githubUserId, login: identity.login },
  });

  if (connection.installationId === null) {
    try {
      const { data } = await getGitHubApp().octokit.request("GET /users/{username}/installation", {
        username: identity.login,
      });
      const result = await bindInstallation(connection, {
        id: data.id,
        account:
          data.account && "id" in data.account
            ? {
                id: Number(data.account.id),
                type: "type" in data.account ? data.account.type : undefined,
              }
            : null,
      });
      if (result.ok)
        connection = await db.gitHubConnection.findUniqueOrThrow({ where: { profileId } });
    } catch (error) {
      if (httpStatus(error) !== 404)
        console.error("GitHub installation lookup failed", String(error));
    }
  }
  return connection;
}

/** A run that has sat in QUEUED or RUNNING this long died without reporting back. */
const STUCK_AFTER_MS = 15 * 60_000;

export function isAnalysisWorking(
  connection: Pick<GitHubConnection, "analysisStatus" | "updatedAt">,
  now: Date = new Date(),
): boolean {
  const active = connection.analysisStatus === "QUEUED" || connection.analysisStatus === "RUNNING";
  return active && now.getTime() - connection.updatedAt.getTime() < STUCK_AFTER_MS;
}
