import path from "node:path";
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// One .env at the monorepo root. dotenv/config would only look in this package's folder.
config({ path: path.resolve(import.meta.dirname, "../../.env"), quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // The CLI (migrations) uses the session pooler; the app uses the transaction pooler at runtime.
    // Optional so `prisma generate` works in CI without a database; migrate commands fail clearly without it.
    url: process.env.DIRECT_URL ?? "",
  },
});
