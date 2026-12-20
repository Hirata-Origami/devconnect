import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { requireEnv } from "@/env/server";

/** Per-request client acting as the signed-in user (reads and refreshes the auth cookies). */
export async function createClient() {
  // Auth reads the clock (token expiry), so it must run at request time, never while prerendering.
  await connection();
  const env = requireEnv("supabase");
  const cookieStore = await cookies();
  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server Components can't write cookies; the proxy refreshes them on every request.
          }
        },
      },
    },
  );
}

/**
 * Admin client with the secret key. Bypasses every rule: use only for actions the
 * server has already authorized, such as deleting an ineligible account.
 */
export function createAdminClient() {
  const env = requireEnv("supabase");
  return createSupabaseClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
