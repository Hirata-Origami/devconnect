import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton, ActionForm, FieldError, Submit, TextField } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { PersonRow } from "@/components/person-row";
import { button, card, heading, title } from "@/components/ui";
import { getNetwork } from "@/server/people/queries";
import { requireProfile } from "@/server/session";
import { createGroup, messagePerson } from "../actions";

export const metadata: Metadata = { title: "New message" };

export default async function NewMessagePage() {
  const { profile } = await requireProfile();
  const people = (await getNetwork(profile)).connected.map((c) => c.person);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className={title}>New message</h1>
      {people.length === 0 ? (
        <section className={`${card} flex flex-col items-start gap-4`}>
          <p className="leading-relaxed">You can message people once you&apos;re connected.</p>
          <Link href="/people" className={button.primary}>
            Find people
          </Link>
        </section>
      ) : (
        <>
          <section className={card} aria-label="Your connections">
            <ul className="divide-line divide-y">
              {people.map((p) => (
                <PersonRow key={p.id} person={p}>
                  <ActionButton
                    action={messagePerson}
                    hidden={{ profileId: p.id }}
                    tone="smallSecondary"
                  >
                    Message
                  </ActionButton>
                </PersonRow>
              ))}
            </ul>
          </section>
          {people.length > 1 && (
            <section className={`${card} flex flex-col gap-5`} aria-labelledby="group">
              <h2 id="group" className={heading}>
                Start a group
              </h2>
              <ActionForm action={createGroup}>
                <TextField name="title" label="Group name" maxLength={60} />
                <fieldset className="flex flex-col gap-1">
                  <legend className="mb-1 text-sm font-semibold">People</legend>
                  {people.map((p) => (
                    <label key={p.id} className="flex min-h-11 items-center gap-3">
                      <input
                        type="checkbox"
                        name="people"
                        value={p.id}
                        className="size-5 accent-(--primary)"
                      />
                      <Avatar person={p} size="sm" />
                      {p.displayName}
                    </label>
                  ))}
                  <FieldError name="people" />
                </fieldset>
                <Submit className="self-start">Start group</Submit>
              </ActionForm>
            </section>
          )}
        </>
      )}
    </div>
  );
}
