import { describe, expect, it } from "vitest";
import { evaluateEnv, formatEnvReport } from "./schema";

const key32 = Buffer.alloc(32, 7).toString("base64");

describe("evaluateEnv", () => {
  it("enables only the features whose variables are all present and valid", () => {
    const report = evaluateEnv({
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      TOKEN_ENCRYPTION_KEY: key32,
      CRON_SECRET: "x".repeat(40),
    });
    expect(report.features.core.enabled).toBe(true);
    expect(report.features.secrets.enabled).toBe(true);
    expect(report.features.supabase).toMatchObject({ enabled: false });
    expect(report.values.secrets?.CRON_SECRET).toHaveLength(40);
  });

  it("lists missing variables without validating the rest of the group", () => {
    const report = evaluateEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co" });
    const status = report.features.supabase;
    expect(status.enabled).toBe(false);
    if (!status.enabled) {
      expect(status.missing).toContain("SUPABASE_SECRET_KEY");
      expect(status.missing).not.toContain("NEXT_PUBLIC_SUPABASE_URL");
    }
  });

  it("treats blank values as missing", () => {
    const report = evaluateEnv({ NEXT_PUBLIC_APP_URL: "   " });
    expect(report.features.core).toMatchObject({
      enabled: false,
      missing: ["NEXT_PUBLIC_APP_URL"],
    });
  });

  it("flags legacy Supabase keys as invalid", () => {
    const report = evaluateEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "eyJhbGciOi-legacy-anon",
      SUPABASE_SECRET_KEY: "sb_secret_abc",
      DATABASE_URL: "postgresql://u:p@h:6543/db",
      DIRECT_URL: "postgresql://u:p@h:5432/db",
    });
    const status = report.features.supabase;
    expect(status.enabled).toBe(false);
    if (!status.enabled) {
      expect(status.invalid.map((i) => i.name)).toEqual(["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]);
    }
  });

  it("rejects an encryption key of the wrong length", () => {
    const report = evaluateEnv({ TOKEN_ENCRYPTION_KEY: "c2hvcnQ=", CRON_SECRET: "x".repeat(40) });
    expect(report.features.secrets.enabled).toBe(false);
  });

  it("never prints values in the report", () => {
    const secret = "sb_secret_DO_NOT_PRINT";
    const text = formatEnvReport(evaluateEnv({ SUPABASE_SECRET_KEY: secret }));
    expect(text).not.toContain(secret);
    expect(text).toContain("NEXT_PUBLIC_SUPABASE_URL missing");
  });
});
