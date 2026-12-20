"use server";

import { getDb } from "@devconnect/db";
import { refresh } from "next/cache";
import { isAnalysisWorking, requestAnalysis } from "@/server/github/connection";
import { requireProfile } from "@/server/session";

/** "Read again": re-run GitHub analysis for the signed-in user's own installation. */
export async function reanalyzeGitHub(): Promise<void> {
  const { profile } = await requireProfile();
  const connection = await getDb().gitHubConnection.findUnique({
    where: { profileId: profile.id },
    select: { installationId: true, suspendedAt: true, analysisStatus: true, updatedAt: true },
  });
  if (!connection?.installationId || connection.suspendedAt) return;
  if (isAnalysisWorking(connection)) return;
  await requestAnalysis(profile.id, "manual", true);
  refresh();
}
