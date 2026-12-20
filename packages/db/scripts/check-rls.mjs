// Fails if any table in a schema reachable by Supabase's APIs has Row Level Security off.
// Run after migrations (CI or locally): pnpm --filter @devconnect/db check:rls
import pg from "pg";

const url = process.env.DIRECT_URL;
if (!url) {
  console.error("DIRECT_URL is not set.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const { rows } = await client.query(`
    select n.nspname as schema, c.relname as table
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p')
      and n.nspname in ('public', 'app')
      and not c.relrowsecurity
    order by 1, 2`);
  if (rows.length > 0) {
    console.error("Tables without row level security:");
    for (const r of rows) console.error(`  ${r.schema}.${r.table}`);
    process.exit(1);
  }
  console.log("RLS check passed: every table in public and app has row level security enabled.");
} finally {
  await client.end();
}
