import { getDb, type Profile } from "@devconnect/db";
import type { User } from "@supabase/supabase-js";
import { button, card } from "@/components/ui";
import { SkillBands, type SkillBandItem } from "@/components/skill-bands";
import { installUrl, manageInstallationUrl } from "@/server/github/app";
import { isAnalysisWorking, syncGitHubConnection } from "@/server/github/connection";
import { linkGitHub } from "../auth/actions";
import { reanalyzeGitHub } from "./actions";
import { RefreshWhileWorking } from "./refresh-while-working";

/** Skills shown before "Show all": enough to read at a glance. */
const TOP_SKILLS = 12;

const NOTICES: Record<string, string> = {
  link: "Linking didn't finish. Try again.",
  other_account:
    "That installation belongs to a different GitHub account. Install DevConnect on the account you linked.",
  organization:
    "Organization installs aren't supported yet. Install DevConnect on your personal account.",
  not_linked: "Link your GitHub account first, then choose repositories.",
};

function SeatRing() {
  return (
    <span
      aria-hidden="true"
      className="border-seat bg-seat-soft grid size-12 flex-none place-items-center rounded-full border-[3px] border-dashed"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
    </span>
  );
}

function Notice({ code }: { code?: string }) {
  const text = code ? NOTICES[code] : undefined;
  if (!text) return null;
  return (
    <p role="alert" className="text-danger mt-2 text-sm font-medium">
      {text}
    </p>
  );
}

function SeatCard({
  title,
  body,
  notice,
  children,
}: {
  title: string;
  body: string;
  notice?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`${card} flex flex-col gap-4 sm:flex-row sm:items-center`}>
      <SeatRing />
      <div className="flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-ink-quiet text-sm leading-relaxed">{body}</p>
        <Notice code={notice} />
      </div>
      {children}
    </div>
  );
}

export async function GitHubSection({
  profile,
  user,
  notice,
}: {
  profile: Profile;
  user: User;
  notice?: string;
}) {
  const connection = await syncGitHubConnection(profile.id, user);

  if (!connection) {
    return (
      <SeatCard
        title="Link GitHub"
        body="DevConnect reads your repositories to show what you have actually built. You choose which repos, and private code is never shown."
        notice={notice}
      >
        <form action={linkGitHub}>
          <button type="submit" className={button.primary}>
            Link GitHub
          </button>
        </form>
      </SeatCard>
    );
  }

  if (!connection.installationId || connection.suspendedAt) {
    return (
      <SeatCard
        title="Choose repositories"
        body={`Install DevConnect on @${connection.login} and pick the repositories it may read. Access is read-only. Private repos count toward your skills, but their names and code are never shown or sent to an AI service.`}
        notice={notice}
      >
        <a href={installUrl()} className={button.primary}>
          Choose repositories
        </a>
      </SeatCard>
    );
  }

  const working = isAnalysisWorking(connection);
  const skills = await getDb().skill.findMany({
    where: { profileId: profile.id, source: "github" },
    orderBy: { score: "desc" },
    select: { name: true, band: true, evidence: true },
  });
  const repoCount = await getDb().gitHubRepo.count({ where: { profileId: profile.id } });

  return (
    <div className={`${card} flex flex-col gap-6`}>
      {working && <RefreshWhileWorking />}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-semibold">What your GitHub shows</p>
          <p className="text-ink-quiet text-sm" aria-live="polite">
            {working
              ? "Reading your repositories. This takes a minute or two."
              : connection.analyzedAt
                ? `From ${repoCount} ${repoCount === 1 ? "repository" : "repositories"} on @${connection.login}, last read ${connection.analyzedAt.toLocaleDateString("en", { month: "short", day: "numeric" })}.`
                : `Connected to @${connection.login}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={manageInstallationUrl(connection.installationId)} className={button.secondary}>
            Choose repositories
          </a>
          {!working && (
            <form action={reanalyzeGitHub}>
              <button type="submit" className={button.secondary}>
                Read again
              </button>
            </form>
          )}
        </div>
      </div>

      {connection.analysisStatus === "FAILED" && (
        <p
          role="alert"
          className="bg-danger-soft text-danger rounded-control p-4 text-sm font-medium"
        >
          {connection.analysisError ?? "We couldn't read your repositories."} Use Read again to
          retry.
        </p>
      )}

      {skills.length > 0 ? (
        <div className="flex flex-col gap-5">
          <SkillBands skills={(skills as unknown as SkillBandItem[]).slice(0, TOP_SKILLS)} />
          {skills.length > TOP_SKILLS && (
            <details className="group flex flex-col gap-5">
              <summary className="text-ink-quiet hover:text-ink min-h-11 cursor-pointer content-center text-sm font-semibold">
                Show all {skills.length} skills
              </summary>
              <div className="pt-3">
                <SkillBands skills={(skills as unknown as SkillBandItem[]).slice(TOP_SKILLS)} />
              </div>
            </details>
          )}
        </div>
      ) : (
        !working && (
          <p className="text-ink-quiet text-sm leading-relaxed">
            No skills yet. Skills come from repositories where you have commits on the default
            branch. Add more repositories, or push to the ones you picked.
          </p>
        )
      )}
    </div>
  );
}
