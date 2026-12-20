import { getDb } from "@devconnect/db";
import { NextResponse, type NextRequest } from "next/server";
import { requireEnv } from "@/env/server";
import { bindInstallation, clearGitHubData, requestAnalysis } from "@/server/github/connection";
import { verifyWebhookSignature } from "@/server/github/signature";
import { planWebhook, type WebhookAction } from "@/server/github/webhook-plan";

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

async function run(action: WebhookAction): Promise<string> {
  const db = getDb();
  switch (action.type) {
    case "ignore":
      return `ignored: ${action.why}`;
    case "bind": {
      const accountId = action.installation.account?.id;
      if (accountId === undefined) return "no account";
      const connection = await db.gitHubConnection.findUnique({
        where: { githubUserId: BigInt(accountId) },
      });
      // Not linked yet: the profile picks the installation up when they link GitHub.
      if (!connection) return "no matching profile yet";
      const result = await bindInstallation(connection, action.installation);
      return result.ok ? "bound" : `not bound: ${result.reason}`;
    }
    case "clear": {
      const connection = await db.gitHubConnection.findUnique({
        where: { installationId: BigInt(action.installationId) },
      });
      if (!connection) return "unknown installation";
      await clearGitHubData(connection.profileId, action.keepInstallation);
      return action.keepInstallation ? "suspended" : "uninstalled";
    }
    case "remove-repos": {
      const connection = await db.gitHubConnection.findUnique({
        where: { installationId: BigInt(action.installationId) },
      });
      if (!connection) return "unknown installation";
      await db.gitHubRepo.deleteMany({
        where: { profileId: connection.profileId, id: { in: action.repoIds.map(BigInt) } },
      });
      return "repos removed";
    }
    case "analyze": {
      const connection = await db.gitHubConnection.findUnique({
        where: { installationId: BigInt(action.installationId) },
      });
      if (!connection || connection.suspendedAt) return "unknown or suspended installation";
      await requestAnalysis(connection.profileId, action.reason);
      return "analysis queued";
    }
  }
}

export async function POST(request: NextRequest) {
  const secret = requireEnv("githubApp").GITHUB_APP_WEBHOOK_SECRET;
  // Verify the exact bytes GitHub signed before trusting or even parsing them.
  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  const event = request.headers.get("x-github-event") ?? "";
  const deliveryId = request.headers.get("x-github-delivery");
  if (!deliveryId) return NextResponse.json({ error: "missing delivery id" }, { status: 400 });

  try {
    await getDb().webhookDelivery.create({ data: { id: deliveryId, event } });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ ok: true, duplicate: true });
    throw error;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const results: string[] = [];
  try {
    for (const action of planWebhook(event, payload as Parameters<typeof planWebhook>[1])) {
      results.push(await run(action));
    }
  } catch (error) {
    // Forget the delivery so a redelivery from GitHub's dashboard is processed again.
    await getDb()
      .webhookDelivery.delete({ where: { id: deliveryId } })
      .catch(() => {});
    throw error;
  }
  return NextResponse.json({ ok: true, results });
}
