// Gives one account the ADMIN role: pnpm --filter @devconnect/db make-admin <handle>
// The first admin can't be made in the app; after that, admins add moderators at /admin/people.
import pg from "pg";

const handle = process.argv[2]?.replace(/^@/, "").toLowerCase();
if (!handle) {
  console.error("Usage: pnpm --filter @devconnect/db make-admin <handle>");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DIRECT_URL });
await client.connect();
try {
  const { rowCount } = await client.query(
    `UPDATE app."Profile" SET "platformRole" = 'ADMIN' WHERE handle = $1 AND "ageBand" = 'ADULT'`,
    [handle],
  );
  console.log(
    rowCount ? `@${handle} is an admin now.` : `No adult account with the handle @${handle}.`,
  );
  process.exitCode = rowCount ? 0 : 1;
} finally {
  await client.end();
}
