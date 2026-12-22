import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

loadEnvConfig(path.resolve(__dirname, "../.."));

const PORT = 3200;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false, // files run side by side, tests in a file in order
  workers: 4,
  // The shared test database is a continent away: a page can take several round trips of 200 ms.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        // Locally use the installed Edge so no browser download is needed.
        channel: process.env.CI ? undefined : "msedge",
      },
    },
  ],
  webServer: {
    // E2E_BUILT=1 tests the last `pnpm build`, which is faster and closer to production.
    command: `pnpm exec next ${process.env.E2E_BUILT ? "start" : "dev"} -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    // A running job server would act on test content (the AI check hides it mid-test).
    env: { INNGEST_DEV: "http://localhost:1" },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
