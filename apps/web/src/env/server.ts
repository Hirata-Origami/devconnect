import "server-only";
import { evaluateEnv, formatEnvReport, type Feature, type FeatureEnv } from "./schema";

const isDev = process.env.NODE_ENV !== "production";

const report = evaluateEnv({
  ...process.env,
  // Local development works without a .env file at all.
  NEXT_PUBLIC_APP_URL:
    process.env.NEXT_PUBLIC_APP_URL ?? (isDev ? "http://localhost:3000" : undefined),
});

export const envReport = report;

export class FeatureDisabledError extends Error {
  override readonly name = "FeatureDisabledError";
  constructor(readonly feature: Feature) {
    super(
      `Feature "${feature}" is not configured. Run the app and read the environment report, ` +
        `or see docs/SETUP.md.`,
    );
  }
}

export function isEnabled(feature: Feature): boolean {
  return report.features[feature].enabled;
}

/** Returns a feature's validated variables, or throws if the feature is not configured. */
export function requireEnv<F extends Feature>(feature: F): FeatureEnv<F> {
  const values = report.values[feature];
  if (!values) throw new FeatureDisabledError(feature);
  return values as FeatureEnv<F>;
}

export function assertCoreEnv(): void {
  if (!report.features.core.enabled && process.env.SKIP_ENV_VALIDATION !== "1") {
    throw new Error(`Required environment is invalid.\n${formatEnvReport(report)}`);
  }
}

export { formatEnvReport };
