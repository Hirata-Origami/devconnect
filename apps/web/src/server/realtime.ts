import "server-only";
import { isEnabled, requireEnv } from "@/env/server";

/**
 * Sends "something changed" pings over Supabase Realtime. No content travels here: a tab
 * that hears a ping re-reads from our server, which checks access again. Best effort.
 */
async function broadcast(topics: string[], event: string): Promise<void> {
  if (!isEnabled("supabase") || topics.length === 0) return;
  const env = requireEnv("supabase");
  try {
    const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: env.SUPABASE_SECRET_KEY, "content-type": "application/json" },
      body: JSON.stringify({
        messages: [...new Set(topics)].map((topic) => ({
          topic,
          event,
          payload: {},
          private: true,
        })),
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) console.error("Realtime ping refused", res.status, await res.text());
  } catch (error) {
    console.error("Realtime ping failed", String(error));
  }
}

export const pingUser = (ids: string[]) =>
  broadcast(
    ids.map((id) => `user:${id}`),
    "changed",
  );
export const pingConversation = (id: string) => broadcast([`conversation:${id}`], "changed");
