import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { PersonRow } from "@/components/person-row";
import { button, card, heading, title } from "@/components/ui";
import { getNetwork } from "@/server/people/queries";
import { requireProfile } from "@/server/session";
import { answerConnection, disconnect, setFollow } from "../actions";
import { messagePerson } from "../messages/actions";

export const metadata: Metadata = { title: "Your network" };

function Section({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${card} flex flex-col gap-4`} aria-labelledby={id}>
      <h2 id={id} className={heading}>
        {label}
      </h2>
      <ul className="divide-line divide-y">{children}</ul>
    </section>
  );
}

export default async function NetworkPage() {
  const { profile } = await requireProfile();
  const { received, sent, connected, following, pages } = await getNetwork(profile);
  return (
    <div className="flex flex-col gap-8">
      <h1 className={title}>Your network</h1>
      {received.length > 0 && (
        <Section id="received" label="Waiting for your answer">
          {received.map(({ person, note }) => (
            <PersonRow key={person.id} person={person} reason={note}>
              <ActionButton
                action={answerConnection}
                hidden={{ profileId: person.id, accept: "yes" }}
                tone="smallPrimary"
              >
                Accept
              </ActionButton>
              <ActionButton
                action={answerConnection}
                hidden={{ profileId: person.id, accept: "no" }}
                tone="smallSecondary"
              >
                Decline
              </ActionButton>
            </PersonRow>
          ))}
        </Section>
      )}
      {connected.length > 0 ? (
        <Section id="connected" label={`Connections (${connected.length})`}>
          {connected.map(({ person }) => (
            <PersonRow key={person.id} person={person}>
              <ActionButton
                action={messagePerson}
                hidden={{ profileId: person.id }}
                tone="smallSecondary"
              >
                Message
              </ActionButton>
              <ActionButton
                action={disconnect}
                hidden={{ profileId: person.id }}
                tone="quiet"
                confirm={`Remove ${person.displayName} from your connections?`}
              >
                Remove
              </ActionButton>
            </PersonRow>
          ))}
        </Section>
      ) : (
        <section className={`${card} flex flex-col items-start gap-4`}>
          <p className="leading-relaxed">
            No connections yet. Start with someone whose work you like.
          </p>
          <Link href="/people" className={button.primary}>
            Find people
          </Link>
        </section>
      )}
      {sent.length > 0 && (
        <Section id="sent" label="Requests you sent">
          {sent.map(({ person }) => (
            <PersonRow key={person.id} person={person}>
              <ActionButton action={disconnect} hidden={{ profileId: person.id }} tone="quiet">
                Withdraw
              </ActionButton>
            </PersonRow>
          ))}
        </Section>
      )}
      {following.length > 0 && (
        <Section id="following" label="People you follow">
          {following.map((person) => (
            <PersonRow key={person.id} person={person}>
              <ActionButton
                action={setFollow}
                hidden={{ profileId: person.id, on: "no" }}
                tone="quiet"
              >
                Unfollow
              </ActionButton>
            </PersonRow>
          ))}
        </Section>
      )}
      {pages.length > 0 && (
        <Section id="pages" label="Pages you follow">
          {pages.map((p) => (
            <li key={p.slug} className="py-3 first:pt-0 last:pb-0">
              <Link href={`/pages/${p.slug}`} className="font-semibold hover:underline">
                {p.name}
              </Link>
            </li>
          ))}
        </Section>
      )}
    </div>
  );
}
