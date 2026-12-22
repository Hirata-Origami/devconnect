import { getDb } from "@devconnect/db";
import type { Metadata } from "next";
import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import {
  ActionButton,
  ActionForm,
  CheckField,
  SelectField,
  Submit,
  TextArea,
  TextField,
} from "@/components/action-form";
import { PersonRow } from "@/components/person-row";
import { button, card, heading, title } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/server/session";
import { setBlock } from "../actions";
import { deleteAccount, updatePreferences, updateProfile } from "./actions";
import { GitHubSection } from "./github-section";
import { PushToggle } from "./push-toggle";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const { profile } = await requireProfile();
  const params = await searchParams;
  const notice =
    params.error === "link"
      ? "link"
      : typeof params.github === "string"
        ? params.github
        : undefined;
  const db = getDb();
  const supabase = await createClient();
  const [{ data }, blocks, linked] = await Promise.all([
    supabase.auth.getUser(),
    db.block.findMany({
      where: { blockerId: profile.id },
      include: {
        blocked: { select: { id: true, handle: true, displayName: true, avatarUrl: true } },
      },
    }),
    db.gitHubConnection.count({ where: { profileId: profile.id } }),
  ]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <div className="flex items-center justify-between">
        <h1 className={title}>Settings</h1>
        <form action={signOut}>
          <button type="submit" className={button.quiet}>
            Sign out
          </button>
        </form>
      </div>

      {profile.ageBand === "TEEN" && (
        <p className="bg-joined-soft text-on-joined-soft rounded-control p-4 text-sm leading-relaxed">
          Your account has extra protections: adults you aren&apos;t connected with can&apos;t
          message you directly, invite you or find you in search. If you join a team, everyone on it
          can write in the team chat, and you can report any message. Paid projects are for people
          18 and older.
        </p>
      )}

      <section className={`${card} flex flex-col gap-5`} aria-labelledby="github">
        <h2 id="github" className={heading}>
          GitHub
        </h2>
        {data.user && <GitHubSection profile={profile} user={data.user} notice={notice} />}
      </section>

      <section className={`${card} flex flex-col gap-5`} aria-labelledby="profile">
        <h2 id="profile" className={heading}>
          Profile
        </h2>
        <ActionForm action={updateProfile}>
          <TextField
            name="displayName"
            label="Name"
            defaultValue={profile.displayName}
            maxLength={60}
          />
          <TextField
            name="headline"
            label="Headline"
            defaultValue={profile.headline}
            maxLength={120}
          />
          <TextArea name="bio" label="About you" defaultValue={profile.bio} maxLength={2000} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              name="roles"
              label="What you work on"
              hint="Separate with commas: backend, product design"
              defaultValue={profile.roles.join(", ")}
            />
            <TextField
              name="tags"
              label="Skills and tools you know"
              hint="Shown apart from what GitHub proves."
              defaultValue={profile.tags.join(", ")}
            />
            <SelectField
              name="availability"
              label="Are you looking?"
              options={{
                LOOKING: "Looking for a project",
                OPEN: "Open to ideas",
                BUSY: "Not taking anything on",
              }}
              defaultValue={profile.availability}
            />
            <TextField
              name="hoursPerWeek"
              label="Hours a week"
              type="number"
              defaultValue={profile.hoursPerWeek}
            />
            <TextField
              name="location"
              label="City or region"
              defaultValue={profile.location}
              maxLength={80}
            />
            <TextField
              name="timezone"
              label="Time zone"
              placeholder="Europe/Berlin"
              defaultValue={profile.timezone}
            />
          </div>
          <TextField
            name="websiteUrl"
            label="Website"
            type="url"
            defaultValue={profile.websiteUrl}
          />
          {profile.ageBand === "ADULT" && linked > 0 && (
            <CheckField
              name="githubPhoto"
              label="Use my GitHub photo"
              defaultChecked={!!profile.avatarUrl}
            />
          )}
          <Submit className="self-start">Save profile</Submit>
        </ActionForm>
      </section>

      <section className={`${card} flex flex-col gap-5`} aria-labelledby="preferences">
        <h2 id="preferences" className={heading}>
          Contact and notices
        </h2>
        <ActionForm action={updatePreferences}>
          <CheckField
            name="followOnly"
            label="Creator mode"
            hint="People follow you instead of asking to connect. Your current connections stay."
            defaultChecked={profile.followOnly}
          />
          <CheckField
            name="emailDigest"
            label="Daily email"
            hint="One email a day, only when there's something you haven't seen."
            defaultChecked={profile.emailDigest}
          />
          <Submit className="self-start">Save preferences</Submit>
        </ActionForm>
        <PushToggle />
      </section>

      {blocks.length > 0 && (
        <section className={`${card} flex flex-col gap-5`} aria-labelledby="blocked">
          <h2 id="blocked" className={heading}>
            People you blocked
          </h2>
          <ul className="divide-line divide-y">
            {blocks.map(({ blocked }) => (
              <PersonRow key={blocked.id} person={blocked}>
                <ActionButton
                  action={setBlock}
                  hidden={{ profileId: blocked.id, on: "no" }}
                  tone="smallSecondary"
                >
                  Unblock
                </ActionButton>
              </PersonRow>
            ))}
          </ul>
        </section>
      )}

      <section className={`${card} flex flex-col gap-5`} aria-labelledby="data">
        <h2 id="data" className={heading}>
          Your data
        </h2>
        <p className="leading-relaxed">
          Read{" "}
          <Link href="/privacy" className="font-semibold underline underline-offset-4">
            what we keep and why
          </Link>
          , or take a copy with you.
        </p>
        <a href="/settings/export" download className={`${button.secondary} self-start`}>
          Download my data
        </a>
        <details>
          <summary className="text-danger min-h-11 cursor-pointer content-center font-semibold">
            Delete account
          </summary>
          <ActionForm action={deleteAccount} className="flex flex-col gap-4 pt-3">
            <p className="leading-relaxed">
              This deletes your profile, posts, messages and the projects you own, including their
              boards and chats for everyone on them. It can&apos;t be undone.
            </p>
            <TextField name="handle" label={`Type ${profile.handle} to confirm`} />
            <Submit tone="danger" className="self-start">
              Delete my account
            </Submit>
          </ActionForm>
        </details>
      </section>
    </div>
  );
}
