import "server-only";
import { App } from "octokit";
import { requireEnv } from "@/env/server";

let app: App | undefined;

/** The DevConnect GitHub App, authenticated with its private key (JWT). */
export function getGitHubApp(): App {
  if (app) return app;
  const env = requireEnv("githubApp");
  app = new App({
    appId: env.GITHUB_APP_ID,
    privateKey: Buffer.from(env.GITHUB_APP_PRIVATE_KEY_BASE64, "base64").toString("utf8"),
  });
  return app;
}

export function installUrl(): string {
  return `https://github.com/apps/${requireEnv("githubApp").GITHUB_APP_SLUG}/installations/new`;
}

export function manageInstallationUrl(installationId: bigint | string): string {
  return `https://github.com/settings/installations/${installationId}`;
}

/** Octokit throws RequestError with a numeric `status`. */
export function httpStatus(error: unknown): number | undefined {
  return typeof error === "object" && error !== null && "status" in error
    ? Number((error as { status: unknown }).status)
    : undefined;
}
