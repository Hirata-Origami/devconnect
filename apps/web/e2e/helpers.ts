import { randomBytes } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secret = process.env.SUPABASE_SECRET_KEY!;

export const admin = () =>
  createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });

export interface TestUser {
  id: string;
  email: string;
  password: string;
}

/** Creates a confirmed throwaway user. Always pair with deleteTestUser. */
export async function createTestUser(): Promise<TestUser> {
  const tag = randomBytes(6).toString("hex");
  const email = `e2e-${tag}@example.test`;
  const password = randomBytes(18).toString("base64url");
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Test Builder" },
  });
  if (error || !data.user) throw error ?? new Error("createUser returned no user");
  return { id: data.user.id, email, password };
}

export async function deleteTestUser(user: TestUser): Promise<void> {
  await admin().auth.admin.deleteUser(user.id);
}

export async function userExists(id: string): Promise<boolean> {
  const { data } = await admin().auth.admin.getUserById(id);
  return !!data.user;
}

/**
 * Signs the user in and puts the session cookies into the browser, encoded by
 * @supabase/ssr itself so the format always matches what the app reads.
 */
export async function signIn(context: BrowserContext, user: TestUser, baseURL: string) {
  const jar: { name: string; value: string }[] = [];
  const supabase = createServerClient(url, publishable, {
    cookies: {
      getAll: () => jar,
      setAll: (cookies) => {
        for (const c of cookies) {
          const i = jar.findIndex((x) => x.name === c.name);
          if (i >= 0) jar.splice(i, 1);
          if (c.value) jar.push({ name: c.name, value: c.value });
        }
      },
    },
  });
  const { error } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  });
  if (error) throw error;
  await context.addCookies(jar.map((c) => ({ ...c, url: baseURL, sameSite: "Lax" as const })));
}
