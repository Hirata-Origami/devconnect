"use server";

import { getDb } from "@devconnect/db";
import { refresh } from "next/cache";
import { requestAnalysis } from "@/server/github/connection";
import { requireProfile } from "@/server/session";

/** "Read again": re-run GitHub analysis for the signed-in user's own installation. */
export async function reanalyzeGitHub(): Promise<void> {
  const { profile } = await requireProfile();
  const connection = await getDb().gitHubConnection.findUnique({
    where: { profileId: profile.id },
    select: { installationId: true, suspendedAt: true, analysisStatus: true },
  });
  if (!connection?.installationId || connection.suspendedAt) return;
  if (connection.analysisStatus === "QUEUED" || connection.analysisStatus === "RUNNING") return;
  await requestAnalysis(profile.id, "manual");
  refresh();
}
