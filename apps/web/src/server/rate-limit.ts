import "server-only";
import { getDb } from "@devconnect/db";
import { isEnabled, requireEnv } from "@/env/server";
import { ActionError } from "./errors";

async function countInRedis(key: string, windowSec: number): Promise<number> {
  const env = requireEnv("redis");
  const res = await fetch(`${env.UPSTASH_REDIS_REST_URL}/multi-exec`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}` },
    body: JSON.stringify([
      ["INCR", key],
      ["EXPIRE", key, windowSec, "NX"],
    ]),
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) throw new Error(`Upstash ${res.status}`);
  const [incr] = (await res.json()) as [{ result: number }];
  return incr.result;
}

async function countInPostgres(key: string, windowSec: number): Promise<number> {
  const rows = await getDb().$queryRaw<{ count: number }[]>`
    INSERT INTO app."RateLimit" AS r (key, count, "expiresAt")
    VALUES (${key}, 1, (now() AT TIME ZONE 'utc') + make_interval(secs => ${windowSec}))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN r."expiresAt" < (now() AT TIME ZONE 'utc') THEN 1 ELSE r.count + 1 END,
      "expiresAt" = CASE WHEN r."expiresAt" < (now() AT TIME ZONE 'utc')
        THEN excluded."expiresAt" ELSE r."expiresAt" END
    RETURNING count`;
  return rows[0]?.count ?? 1;
}

/** Fixed-window limit, shared by every server. Upstash when configured, Postgres otherwise. */
export async function rateLimit(name: string, who: string, max: number, windowSec: number) {
  const key = `rl:${name}:${who}`;
  let count: number;
  try {
    count = isEnabled("redis")
      ? await countInRedis(key, windowSec)
      : await countInPostgres(key, windowSec);
  } catch (error) {
    // A broken counter shouldn't take the whole product down with it.
    console.error("Rate limit check failed", { name, error: String(error) });
    return;
  }
  if (count > max) throw new ActionError("You're doing that a lot. Wait a little and try again.");
}
