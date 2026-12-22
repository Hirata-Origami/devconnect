import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client";

export * from "./generated/client";

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. See docs/SETUP.md, step 1.");
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    // DB_LOG=1 prints every query, for counting round trips.
    log: process.env.DB_LOG ? ["query"] : undefined,
  });
}

// One client per server process; dev hot reload would otherwise open a new pool each edit.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function getDb(): PrismaClient {
  globalForPrisma.prisma ??= createClient();
  return globalForPrisma.prisma;
}
