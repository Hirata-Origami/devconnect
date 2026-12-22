import { getDb } from "@devconnect/db";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGitHubApp, httpStatus } from "@/server/github/app";
import { bindInstallation, syncGitHubConnection } from "@/server/github/connection";

/**
 * GitHub sends people here after they install or change the app (the app's Setup URL).
 * The installation_id in the URL is untrusted: anyone can type one. We ask GitHub who
 * owns it and bind it only if that is this user's linked GitHub account.
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const home = (status?: string) =>
    NextResponse.redirect(new URL(status ? `/settings?github=${status}` : "/settings", origin));

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.redirect(new URL("/login", origin));

  const profile = await getDb().profile.findUnique({
    where: { id: data.user.id },
    select: { id: true },
  });
  if (!profile) return NextResponse.redirect(new URL("/onboarding", origin));

  const connection = await syncGitHubConnection(profile.id, data.user);
  if (!connection) return home("link");

  const rawId = searchParams.get("installation_id");
  if (!rawId || !/^\d{1,15}$/.test(rawId)) return home();

  try {
    const { data: installation } = await getGitHubApp().octokit.request(
      "GET /app/installations/{installation_id}",
      { installation_id: Number(rawId) },
    );
    const account =
      installation.account && "id" in installation.account
        ? {
            id: Number(installation.account.id),
            type: "type" in installation.account ? installation.account.type : undefined,
          }
        : null;
    const result = await bindInstallation(connection, { id: installation.id, account });
    return home(result.ok ? undefined : result.reason);
  } catch (error) {
    if (httpStatus(error) === 404) return home("other_account");
    throw error;
  }
}
