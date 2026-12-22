import { getDb } from "@devconnect/db";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ActionButton, ActionForm, SelectField, Submit, TextArea } from "@/components/action-form";
import { PersonRow } from "@/components/person-row";
import { PostList } from "@/components/post-list";
import { SeatRing } from "@/components/seats";
import { button, card, heading } from "@/components/ui";
import { listPosts } from "@/server/feed/service";
import { suggestPeople, suggestProjects } from "@/server/match/service";
import { requireProfile } from "@/server/session";
import { connect, createPost, setFollow } from "../actions";

export const metadata: Metadata = { title: "Feed" };

const query = z.object({
  show: z.enum(["network", "everyone"]).catch("network"),
  before: z.coerce.date().optional().catch(undefined),
});

export default async function FeedPage({ searchParams }: PageProps<"/home">) {
  const { profile } = await requireProfile();
  const { show, before } = query.parse(await searchParams);
  const db = getDb();
  const [{ posts, next }, projects, people, mine, pages, github] = await Promise.all([
    listPosts(profile, { kind: show }, before),
    suggestProjects(profile, 3),
    suggestPeople(profile, 3),
    db.project.findMany({
      where: {
        members: { some: { profileId: profile.id, leftAt: null } },
        status: { not: "ARCHIVED" },
      },
      select: { id: true, title: true },
    }),
    db.page.findMany({
      where: { ownerId: profile.id, hiddenAt: null },
      select: { id: true, name: true },
    }),
    db.gitHubConnection.findUnique({
      where: { profileId: profile.id },
      select: { installationId: true },
    }),
  ]);
  const tab = (value: typeof show, label: string) => (
    <Link
      href={value === "network" ? "/home" : "/home?show=everyone"}
      aria-current={show === value ? "page" : undefined}
      className={`min-h-11 content-center border-b-2 text-sm font-semibold ${
        show === value ? "border-primary" : "text-ink-quiet hover:text-ink border-transparent"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-6">
        <h1 className="sr-only">Feed</h1>
        {!github?.installationId && (
          <section className={`${card} flex flex-col gap-4 sm:flex-row sm:items-center`}>
            <SeatRing size="md" />
            <div className="flex-1">
              <p className="font-semibold">Show what you&apos;ve built</p>
              <p className="text-ink-quiet text-sm leading-relaxed">
                Link GitHub and your profile shows your real work. Suggestions get better too.
              </p>
            </div>
            <Link href="/settings" className={button.smallPrimary}>
              Link GitHub
            </Link>
          </section>
        )}
        <section className={card} aria-label="Write a post">
          <ActionForm action={createPost} resetOnSuccess quiet className="flex flex-col gap-4">
            <TextArea
              name="body"
              label="New post"
              hideLabel
              rows={3}
              placeholder="What did you build, break or learn?"
              maxLength={3000}
            />
            <div className="flex flex-wrap items-end gap-3">
              {mine.length > 0 && (
                <div className="min-w-40 flex-1">
                  <SelectField
                    name="projectId"
                    label="About"
                    options={{
                      "": "No project",
                      ...Object.fromEntries(mine.map((p) => [p.id, p.title])),
                    }}
                  />
                </div>
              )}
              {pages.length > 0 && (
                <div className="min-w-40 flex-1">
                  <SelectField
                    name="pageId"
                    label="Post as"
                    options={{
                      "": profile.displayName,
                      ...Object.fromEntries(pages.map((p) => [p.id, p.name])),
                    }}
                  />
                </div>
              )}
              <Submit className="ml-auto">Post</Submit>
            </div>
          </ActionForm>
        </section>
        <nav aria-label="Feed" className="flex gap-6">
          {tab("network", "Your network")}
          {tab("everyone", "Everyone")}
        </nav>
        <section className={card} aria-label="Posts">
          {posts.length > 0 ? (
            <PostList posts={posts} me={profile.id} />
          ) : (
            <p className="text-ink-quiet leading-relaxed">
              {show === "network"
                ? "Nothing from your network yet. Connect with someone you'd build with, or see what everyone is posting."
                : "No posts yet. Write the first one."}
            </p>
          )}
        </section>
        {next && (
          <Link
            href={`/home?${new URLSearchParams({ show, before: next.toISOString() })}`}
            className={`${button.secondary} self-center`}
          >
            Older posts
          </Link>
        )}
      </div>

      <aside className="flex flex-col gap-6">
        <section className={`${card} flex flex-col gap-4`} aria-labelledby="for-you">
          <h2 id="for-you" className={heading}>
            Seats that fit you
          </h2>
          {projects.length > 0 ? (
            <ul className="divide-line divide-y">
              {projects.map(({ project, reason }) => (
                <li key={project.id} className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0">
                  <Link
                    href={`/projects/${project.slug}`}
                    className="font-semibold hover:underline"
                  >
                    {project.title}
                  </Link>
                  <p className="text-sm leading-relaxed italic">{reason}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-quiet text-sm leading-relaxed">
              No match right now.{" "}
              <Link href="/projects" className="font-semibold underline underline-offset-4">
                Browse every project
              </Link>{" "}
              or{" "}
              <Link href="/projects/new" className="font-semibold underline underline-offset-4">
                start your own
              </Link>
              .
            </p>
          )}
        </section>
        {people.length > 0 && (
          <section className={`${card} flex flex-col gap-4`} aria-labelledby="people">
            <h2 id="people" className={heading}>
              People to build with
            </h2>
            <ul className="divide-line divide-y">
              {people.map(({ person, reason }) => (
                <PersonRow key={person.id} person={person} reason={reason}>
                  <ActionButton
                    action={person.followOnly ? setFollow : connect}
                    hidden={{ profileId: person.id, on: "yes" }}
                    tone="smallSecondary"
                  >
                    {person.followOnly ? "Follow" : "Connect"}
                  </ActionButton>
                </PersonRow>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
