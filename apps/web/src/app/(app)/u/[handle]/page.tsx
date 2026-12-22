import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionButton, ActionForm, Submit, TextArea } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { PostList } from "@/components/post-list";
import { ProjectList } from "@/components/project-list";
import { Prose } from "@/components/prose";
import { ReportButton } from "@/components/report-button";
import { SkillBands, type SkillBandItem } from "@/components/skill-bands";
import { button, card, chip, heading } from "@/components/ui";
import { listPosts } from "@/server/feed/service";
import { canConnect, canFollow, canMessage } from "@/server/people/policy";
import { getProfileFor } from "@/server/people/queries";
import { isStaff, requireProfile } from "@/server/session";
import {
  answerConnection,
  connect,
  disconnect,
  setBlock,
  setFollow,
  setVouch,
} from "../../actions";
import { messagePerson } from "../../messages/actions";

export const metadata: Metadata = { title: "Profile" };

const AVAILABILITY = {
  LOOKING: "Looking for a project",
  OPEN: "Open to ideas",
  BUSY: "Not taking anything on",
} as const;
const TOP_SKILLS = 8;

export default async function ProfilePage({ params }: PageProps<"/u/[handle]">) {
  const { profile: me } = await requireProfile();
  const { handle } = await params;
  if (handle === "me") redirect(`/u/${me.handle}`);
  const view = await getProfileFor(me, handle);
  const { profile, own, relation, reputation, limited } = view;
  const { posts } = view.iBlocked
    ? { posts: [] }
    : await listPosts(me, { kind: "author", id: profile.id });

  const skills = profile.skills as unknown as SkillBandItem[];
  const canVouch = !own && !relation.blocked && (relation.connected || relation.sharedTeam);
  // Skills to vouch for: what GitHub shows first, then what they say they know.
  const known = [
    ...new Map(
      [...skills.slice(0, TOP_SKILLS).map((s) => s.name), ...profile.tags].map((n) => [
        n.toLowerCase(),
        n,
      ]),
    ),
  ];
  const facts = [
    AVAILABILITY[profile.availability],
    ...(profile.hoursPerWeek ? [`${profile.hoursPerWeek} hours a week`] : []),
    ...(!limited && profile.location ? [profile.location] : []),
    ...(!limited && profile.timezone ? [profile.timezone.replaceAll("_", " ")] : []),
    ...(profile.followOnly || view.followers > 0
      ? [`${view.followers} ${view.followers === 1 ? "follower" : "followers"}`]
      : []),
    ...(reputation.shipped > 0
      ? [`${reputation.shipped} ${reputation.shipped === 1 ? "project" : "projects"} shipped`]
      : []),
  ];
  const again = reputation.reviews.filter((r) => r.wouldBuildAgain).length;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-8">
        <header className="flex flex-col gap-5 sm:flex-row">
          <Avatar person={profile} size="xl" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h1 className="font-display text-title font-extrabold break-words">
              {profile.displayName}
            </h1>
            <p className="text-ink-quiet">@{profile.handle}</p>
            {profile.headline && (
              <p className="max-w-prose text-lg leading-relaxed">{profile.headline}</p>
            )}
            <ul className="mt-1 flex flex-wrap gap-2" aria-label="Roles">
              {profile.roles.map((r) => (
                <li key={r} className={`${chip} bg-surface font-semibold`}>
                  {r}
                </li>
              ))}
            </ul>
            <p className="text-ink-quiet text-sm">{facts.join(", ")}</p>
          </div>
        </header>
        {isStaff(me) && profile.accountStatus !== "ACTIVE" && (
          <p
            role="status"
            className="bg-danger-soft text-danger rounded-control p-4 text-sm font-medium"
          >
            This account is {profile.accountStatus.toLowerCase()}.
          </p>
        )}
        {profile.bio && <Prose text={profile.bio} />}

        <section className={`${card} flex flex-col gap-5`} aria-labelledby="work">
          <h2 id="work" className={heading}>
            What {own ? "your" : "their"} GitHub shows
          </h2>
          {skills.length > 0 ? (
            <SkillBands skills={skills.slice(0, TOP_SKILLS)} />
          ) : (
            <p className="text-ink-quiet leading-relaxed">
              {own ? (
                <>
                  Nothing yet.{" "}
                  <Link href="/settings" className="font-semibold underline underline-offset-4">
                    Link GitHub
                  </Link>{" "}
                  to show your real work here.
                </>
              ) : (
                "No repositories linked. Not everyone's work lives on GitHub."
              )}
            </p>
          )}
        </section>

        {known.length > 0 && (
          <section className="flex flex-col gap-3" aria-labelledby="vouched">
            <h2 id="vouched" className={heading}>
              Skills
            </h2>
            <ul className="flex flex-wrap gap-2">
              {known.map(([key, name]) => {
                const by = reputation.vouches.get(key) ?? [];
                const mine = by.includes(me.id);
                const label = by.length > 0 ? `${name} (${by.length})` : name;
                return (
                  <li key={key}>
                    {canVouch ? (
                      <ActionButton
                        action={setVouch}
                        hidden={{ profileId: profile.id, skill: key, on: mine ? "no" : "yes" }}
                        tone="smallSecondary"
                        className={mine ? "bg-joined-soft! text-on-joined-soft!" : ""}
                      >
                        <span className="sr-only">
                          {mine ? "Take back your vouch for " : "Vouch for "}
                        </span>
                        {label}
                      </ActionButton>
                    ) : (
                      <span className={`${chip} bg-surface inline-block`}>{label}</span>
                    )}
                  </li>
                );
              })}
            </ul>
            {(canVouch || reputation.vouches.size > 0) && (
              <p className="text-ink-quiet text-sm">
                {reputation.vouches.size > 0 && "The number is how many people vouch for it. "}
                {canVouch && "Pick the skills you've seen for yourself."}
              </p>
            )}
          </section>
        )}

        {view.projects.length > 0 && (
          <section className={`${card} flex flex-col gap-5`} aria-labelledby="projects">
            <h2 id="projects" className={heading}>
              Projects
            </h2>
            <ProjectList projects={view.projects} />
          </section>
        )}

        {(reputation.reviews.length > 0 || (own && reputation.sealed > 0)) && (
          <section className={`${card} flex flex-col gap-5`} aria-labelledby="reviews">
            <h2 id="reviews" className={heading}>
              From teammates
            </h2>
            {reputation.reviews.length > 0 && (
              <p>
                {again} of {reputation.reviews.length} would build with {own ? "you" : "them"}{" "}
                again.
              </p>
            )}
            {own && reputation.sealed > 0 && (
              <p className="text-ink-quiet text-sm leading-relaxed">
                {reputation.sealed} more waiting.{" "}
                <Link href="/reviews" className="font-semibold underline underline-offset-4">
                  Write yours
                </Link>{" "}
                to read them now.
              </p>
            )}
            <ul className="divide-line divide-y">
              {reputation.reviews.map((r) => (
                <li key={r.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                  <Avatar person={r.from} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <Link href={`/u/${r.from.handle}`} className="font-semibold hover:underline">
                        {r.from.displayName}
                      </Link>
                      , on {r.project.title}
                    </p>
                    <Prose text={r.body} />
                    {r.from.id !== me.id && <ReportButton type="REVIEW" id={r.id} />}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {posts.length > 0 && (
          <section className={`${card} flex flex-col gap-5`} aria-labelledby="posts">
            <h2 id="posts" className={heading}>
              Posts
            </h2>
            <PostList posts={posts} me={me.id} />
          </section>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        {own ? (
          <>
            <Link href="/settings" className={button.primary}>
              Edit profile
            </Link>
            <Link href="/network" className={button.secondary}>
              Your network
            </Link>
            <Link href="/reviews" className={button.secondary}>
              Review teammates
            </Link>
          </>
        ) : (
          <>
            {view.iBlocked && <p className="text-ink-quiet text-sm">You blocked this person.</p>}
            {view.pending === "received" && (
              <section className={`${card} flex flex-col gap-4`}>
                <p>
                  <span className="font-semibold">{profile.displayName}</span> wants to connect.
                </p>
                {view.note && <p className="text-ink-quiet leading-relaxed">{view.note}</p>}
                <div className="flex gap-2">
                  <ActionButton
                    action={answerConnection}
                    hidden={{ profileId: profile.id, accept: "yes" }}
                    tone="smallPrimary"
                  >
                    Accept
                  </ActionButton>
                  <ActionButton
                    action={answerConnection}
                    hidden={{ profileId: profile.id, accept: "no" }}
                    tone="smallSecondary"
                  >
                    Decline
                  </ActionButton>
                </div>
              </section>
            )}
            {view.pending === "sent" && (
              <div className="flex flex-col gap-2">
                <p className="text-ink-quiet text-sm">Your request is waiting for an answer.</p>
                <ActionButton action={disconnect} hidden={{ profileId: profile.id }}>
                  Withdraw request
                </ActionButton>
              </div>
            )}
            {canMessage(me, profile, relation).ok && (
              <ActionButton
                action={messagePerson}
                hidden={{ profileId: profile.id }}
                tone="primary"
              >
                Message
              </ActionButton>
            )}
            {!view.pending && canConnect(me, profile, relation).ok && (
              <ActionForm
                action={connect}
                hidden={{ profileId: profile.id }}
                className={`${card} flex flex-col gap-4`}
              >
                <TextArea
                  name="note"
                  label="Note (optional)"
                  hint="What could you build together?"
                  rows={3}
                  maxLength={300}
                />
                <Submit>Connect</Submit>
              </ActionForm>
            )}
            {view.following ? (
              <ActionButton action={setFollow} hidden={{ profileId: profile.id, on: "no" }}>
                Unfollow
              </ActionButton>
            ) : (
              canFollow(me, profile, relation).ok && (
                <ActionButton
                  action={setFollow}
                  hidden={{ profileId: profile.id, on: "yes" }}
                  tone="primary"
                >
                  Follow
                </ActionButton>
              )
            )}
          </>
        )}
        {!limited && profile.websiteUrl && (
          <a
            href={profile.websiteUrl}
            rel="noopener noreferrer nofollow ugc"
            className="font-semibold break-all underline underline-offset-4"
          >
            {profile.websiteUrl.replace("https://", "")}
          </a>
        )}
        {!limited && profile.github && (
          <a
            href={`https://github.com/${profile.github.login}`}
            rel="noopener noreferrer"
            className="font-semibold break-all underline underline-offset-4"
          >
            github.com/{profile.github.login}
          </a>
        )}
        {!own && (
          <div className="flex flex-col items-start">
            {relation.connected && (
              <ActionButton
                action={disconnect}
                hidden={{ profileId: profile.id }}
                tone="quiet"
                className="-ml-2"
                confirm={`Remove ${profile.displayName} from your connections?`}
              >
                Remove connection
              </ActionButton>
            )}
            <ActionButton
              action={setBlock}
              hidden={{ profileId: profile.id, on: view.iBlocked ? "no" : "yes" }}
              tone="quiet"
              className="-ml-2"
              confirm={
                view.iBlocked
                  ? undefined
                  : `Block ${profile.displayName}? You won't see each other, and any connection ends. They aren't told.`
              }
            >
              {view.iBlocked ? "Unblock" : "Block"}
            </ActionButton>
            <ReportButton type="PROFILE" id={profile.id} />
          </div>
        )}
      </aside>
    </div>
  );
}
