import { z } from "zod";

/**
 * DevConnect's environment, grouped by feature. Only `core` is required to boot;
 * every other group is all-or-nothing: either every variable in it is set and valid,
 * or the feature is reported as disabled with the names of the missing variables.
 * This lets the app run with a partial `.env` while keys are being collected.
 */

const nonEmpty = z.string().trim().min(1);
const base64Key32 = nonEmpty.refine(
  (v) => Buffer.from(v, "base64").length === 32,
  "must be 32 random bytes, base64-encoded (see docs/SETUP.md, step 2)",
);

export const featureSchemas = {
  core: z.object({
    NEXT_PUBLIC_APP_URL: z.url(),
  }),
  supabase: z.object({
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: nonEmpty.startsWith("sb_publishable_", {
      message: "must be a publishable key (sb_publishable_...), not the legacy anon key",
    }),
    SUPABASE_SECRET_KEY: nonEmpty.startsWith("sb_secret_", {
      message: "must be a secret key (sb_secret_...), not the legacy service_role key",
    }),
    DATABASE_URL: nonEmpty.startsWith("postgres", { message: "must be a postgres:// URL" }),
    DIRECT_URL: nonEmpty.startsWith("postgres", { message: "must be a postgres:// URL" }),
  }),
  secrets: z.object({
    TOKEN_ENCRYPTION_KEY: base64Key32,
    CRON_SECRET: nonEmpty.min(32, "must be at least 32 characters"),
  }),
  githubApp: z.object({
    GITHUB_APP_ID: nonEmpty.regex(/^\d+$/, "must be the numeric App ID"),
    GITHUB_APP_SLUG: nonEmpty,
    GITHUB_APP_CLIENT_ID: nonEmpty,
    GITHUB_APP_CLIENT_SECRET: nonEmpty,
    GITHUB_APP_WEBHOOK_SECRET: nonEmpty,
    GITHUB_APP_PRIVATE_KEY_BASE64: nonEmpty.refine(
      (v) => Buffer.from(v, "base64").toString("utf8").includes("PRIVATE KEY"),
      "must be the base64 of the whole .pem file (see docs/SETUP.md, step 5)",
    ),
  }),
  jobs: z.object({
    INNGEST_EVENT_KEY: nonEmpty,
    INNGEST_SIGNING_KEY: nonEmpty,
  }),
  redis: z.object({
    UPSTASH_REDIS_REST_URL: z.url(),
    UPSTASH_REDIS_REST_TOKEN: nonEmpty,
  }),
  email: z.object({
    RESEND_API_KEY: nonEmpty.startsWith("re_", { message: "must start with re_" }),
    EMAIL_FROM: nonEmpty,
  }),
  push: z.object({
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: nonEmpty,
    VAPID_PRIVATE_KEY: nonEmpty,
    VAPID_SUBJECT: nonEmpty.startsWith("mailto:", { message: "must start with mailto:" }),
  }),
  sentry: z.object({
    NEXT_PUBLIC_SENTRY_DSN: z.url(),
  }),
  analytics: z.object({
    NEXT_PUBLIC_POSTHOG_KEY: nonEmpty,
    NEXT_PUBLIC_POSTHOG_HOST: z.url(),
  }),
} as const;

export type Feature = keyof typeof featureSchemas;
export type FeatureEnv<F extends Feature> = z.infer<(typeof featureSchemas)[F]>;

export type FeatureStatus =
  | { enabled: true }
  | { enabled: false; missing: string[]; invalid: { name: string; reason: string }[] };

export interface EnvReport {
  features: Record<Feature, FeatureStatus>;
  values: Partial<{ [F in Feature]: FeatureEnv<F> }>;
}

const isBlank = (v: string | undefined) => v === undefined || v.trim() === "";

export function evaluateEnv(source: Record<string, string | undefined>): EnvReport {
  const features = {} as Record<Feature, FeatureStatus>;
  const values: EnvReport["values"] = {};

  for (const feature of Object.keys(featureSchemas) as Feature[]) {
    const schema = featureSchemas[feature];
    const names = Object.keys(schema.shape);
    const missing = names.filter((n) => isBlank(source[n]));

    if (missing.length > 0) {
      features[feature] = { enabled: false, missing, invalid: [] };
      continue;
    }

    const parsed = schema.safeParse(Object.fromEntries(names.map((n) => [n, source[n]])));
    if (parsed.success) {
      features[feature] = { enabled: true };
      (values as Record<string, unknown>)[feature] = parsed.data;
    } else {
      features[feature] = {
        enabled: false,
        missing: [],
        invalid: parsed.error.issues.map((i) => ({
          name: String(i.path[0]),
          reason: i.message,
        })),
      };
    }
  }

  return { features, values };
}

/** Human-readable startup report. Never prints values, only variable names. */
export function formatEnvReport(report: EnvReport): string {
  const lines = ["DevConnect environment:"];
  for (const [feature, status] of Object.entries(report.features)) {
    if (status.enabled) {
      lines.push(`  [on]  ${feature}`);
    } else {
      const parts = [
        ...status.missing.map((n) => `${n} missing`),
        ...status.invalid.map((i) => `${i.name} ${i.reason}`),
      ];
      lines.push(`  [off] ${feature}: ${parts.join("; ")}`);
    }
  }
  return lines.join("\n");
}
