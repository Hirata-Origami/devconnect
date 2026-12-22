import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ActionButton } from "@/components/action-form";
import { PersonRow } from "@/components/person-row";
import { button, card, field, heading, title } from "@/components/ui";
import { searchPeople, suggestPeople } from "@/server/match/service";
import { requireProfile } from "@/server/session";
import { connect, setFollow } from "../actions";

export const metadata: Metadata = { title: "People" };

const text = z
  .string()
  .trim()
  .max(60)
  .transform((v) => v || undefined)
  .optional()
  .catch(undefined);
const filters = z.object({
  q: text,
  role: text,
  looking: z
    .string()
    .optional()
    .transform((v) => v === "on")
    .catch(false),
  page: z.coerce.number().int().min(1).max(200).catch(1),
});

export default async function PeoplePage({ searchParams }: PageProps<"/people">) {
  const { profile } = await requireProfile();
  const f = filters.parse(await searchParams);
  const searching = !!(f.q || f.role || f.looking || f.page > 1);
  const [suggested, { people, hasMore }] = await Promise.all([
    searching ? [] : suggestPeople(profile, 6),
    searchPeople(profile, f),
  ]);
  const next = new URLSearchParams({ page: String(f.page + 1) });
  if (f.q) next.set("q", f.q);
  if (f.role) next.set("role", f.role);
  if (f.looking) next.set("looking", "on");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className={title}>People who build</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/network" className={button.secondary}>
            Your network
          </Link>
          <Link href="/pages" className={button.secondary}>
            Pages
          </Link>
        </div>
      </div>
      <form className="grid items-end gap-4 sm:grid-cols-[2fr_1fr_auto_auto]" role="search">
        <label className="flex flex-col gap-1.5">
          <span className={field.label}>Name or skill</span>
          <input name="q" type="search" defaultValue={f.q} className={field.input} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={field.label}>Role</span>
          <input name="role" defaultValue={f.role} placeholder="backend" className={field.input} />
        </label>
        <label className="flex min-h-12 items-center gap-2">
          <input
            type="checkbox"
            name="looking"
            defaultChecked={f.looking}
            className="size-5 accent-(--primary)"
          />
          <span className="text-sm font-semibold">Looking for a project</span>
        </label>
        <button className={button.secondary}>Search</button>
      </form>

      {suggested.length > 0 && (
        <section className={`${card} flex flex-col gap-4`} aria-labelledby="suggested">
          <h2 id="suggested" className={heading}>
            Suggested for you
          </h2>
          <ul className="divide-line divide-y">
            {suggested.map(({ person, reason }) => (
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

      <section className={`${card} flex flex-col gap-4`} aria-labelledby="results">
        <h2 id="results" className={heading}>
          {searching ? "Results" : "Everyone"}
        </h2>
        {people.length > 0 ? (
          <ul className="divide-line divide-y">
            {people.map((p) => (
              <PersonRow key={p.id} person={p} />
            ))}
          </ul>
        ) : (
          <p className="text-ink-quiet leading-relaxed">
            {searching
              ? "Nobody matches. Try one word, or a broader role."
              : "You're early. Invite someone you'd build with."}
          </p>
        )}
      </section>
      {hasMore && (
        <Link href={`/people?${next}`} className={`${button.secondary} self-center`}>
          Next page
        </Link>
      )}
    </div>
  );
}
