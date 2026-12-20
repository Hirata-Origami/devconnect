import type { InstallationAccount } from "./ownership";

/** What a webhook delivery asks us to do. Pure, so every event shape is unit-tested. */
export type WebhookAction =
  | { type: "bind"; installation: InstallationAccount }
  | { type: "clear"; installationId: number; keepInstallation: boolean }
  | { type: "remove-repos"; installationId: number; repoIds: number[] }
  | { type: "analyze"; installationId: number; reason: string }
  | { type: "ignore"; why: string };

interface Payload {
  action?: string;
  installation?: { id: number; account?: { id: number; type?: string } | null };
  ref?: string;
  repository?: { default_branch?: string };
  repositories_removed?: { id: number }[];
}

const REPO_CHANGES = new Set([
  "created",
  "deleted",
  "archived",
  "unarchived",
  "renamed",
  "privatized",
  "publicized",
  "transferred",
]);

export function planWebhook(event: string, payload: Payload): WebhookAction[] {
  const installation = payload.installation;
  if (!installation) return [{ type: "ignore", why: "no installation" }];
  const installationId = installation.id;

  switch (event) {
    case "installation":
      switch (payload.action) {
        case "created":
        case "new_permissions_accepted":
        case "unsuspend":
          return [
            {
              type: "bind",
              installation: { id: installationId, account: installation.account ?? null },
            },
          ];
        case "deleted":
          return [{ type: "clear", installationId, keepInstallation: false }];
        case "suspend":
          return [{ type: "clear", installationId, keepInstallation: true }];
        default:
          return [{ type: "ignore", why: `installation.${payload.action}` }];
      }
    case "installation_repositories": {
      const actions: WebhookAction[] = [];
      const removed = payload.repositories_removed?.map((r) => r.id) ?? [];
      if (removed.length) actions.push({ type: "remove-repos", installationId, repoIds: removed });
      actions.push({ type: "analyze", installationId, reason: "repositories changed" });
      return actions;
    }
    case "push": {
      const branch = payload.repository?.default_branch;
      if (!branch || payload.ref !== `refs/heads/${branch}`) {
        return [{ type: "ignore", why: "push to a non-default branch" }];
      }
      return [{ type: "analyze", installationId, reason: "push" }];
    }
    case "repository":
      return payload.action && REPO_CHANGES.has(payload.action)
        ? [{ type: "analyze", installationId, reason: `repository ${payload.action}` }]
        : [{ type: "ignore", why: `repository.${payload.action}` }];
    case "pull_request":
      return payload.action === "closed"
        ? [{ type: "analyze", installationId, reason: "pull request closed" }]
        : [{ type: "ignore", why: `pull_request.${payload.action}` }];
    default:
      return [{ type: "ignore", why: event }];
  }
}
