import { getDb } from "@devconnect/db";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-form";
import { PersonRow } from "@/components/person-row";
import { button, card, field } from "@/components/ui";
import { shortDate } from "@/lib/time";
import { canModerate } from "@/server/moderation/service";
import { isStaff, requireProfile } from "@/server/session";
import { changeAccount, changeRole } from "../actions";

export default async function AccountsPage({ searchParams }: PageProps<"/admin/people">) {
  const { profile } = await requireProfile();
  if (!isStaff(profile)) notFound();
  const { q } = await searchParams;
  const text = typeof q === "string" ? q.trim().slice(0, 60) : "";
  const contains = { contains: text, mode: "insensitive" as const };
  const people = await getDb().profile.findMany({
    // Without a search: everyone who is locked out or on staff.
    where: text
      ? { OR: [{ handle: contains }, { displayName: contains }] }
      : { OR: [{ accountStatus: { not: "ACTIVE" } }, { platformRole: { not: "MEMBER" } }] },
    take: 30,
    orderBy: { handle: "asc" },
  });
  return (
    <div className="flex flex-col gap-6">
      <form role="search" className="flex items-end gap-3">
        <label className="flex flex-1 flex-col gap-1.5">
          <span className={field.label}>Handle or name</span>
          <input name="q" type="search" defaultValue={text} className={field.input} />
        </label>
        <button className={button.secondary}>Search</button>
      </form>
      <section className={card} aria-label="Accounts">
        {people.length === 0 && <p className="text-ink-quiet">Nobody matches.</p>}
        <ul className="divide-line divide-y">
          {people.map((p) => {
            const state = [
              p.platformRole === "MEMBER"
                ? null
                : p.platformRole === "ADMIN"
                  ? "Admin"
                  : "Moderator",
              p.accountStatus === "BANNED" ? "Banned" : null,
              p.accountStatus === "SUSPENDED"
                ? `Suspended until ${p.suspendedUntil ? shortDate(p.suspendedUntil) : "further notice"}`
                : null,
              p.ageBand === "TEEN" ? "Under 18" : null,
            ].filter(Boolean);
            return (
              <PersonRow
                key={p.id}
                person={{ ...p, headline: `@${p.handle}` }}
                reason={state.length ? `${state.join(", ")}.` : null}
              >
                {canModerate(profile, p) &&
                  (p.accountStatus === "ACTIVE" ? (
                    <>
                      <ActionButton
                        action={changeAccount}
                        hidden={{ profileId: p.id, change: "suspend", note: "" }}
                        tone="danger"
                        confirm={`Suspend ${p.displayName} for 7 days?`}
                      >
                        Suspend
                      </ActionButton>
                      <ActionButton
                        action={changeAccount}
                        hidden={{ profileId: p.id, change: "ban", note: "" }}
                        tone="danger"
                        confirm={`Ban ${p.displayName}?`}
                      >
                        Ban
                      </ActionButton>
                    </>
                  ) : (
                    <ActionButton
                      action={changeAccount}
                      hidden={{ profileId: p.id, change: "reinstate", note: "" }}
                      tone="smallSecondary"
                    >
                      Reinstate
                    </ActionButton>
                  ))}
                {profile.platformRole === "ADMIN" &&
                  p.platformRole !== "ADMIN" &&
                  p.ageBand === "ADULT" && (
                    <ActionButton
                      action={changeRole}
                      hidden={{
                        profileId: p.id,
                        role: p.platformRole === "MEMBER" ? "MODERATOR" : "MEMBER",
                      }}
                      tone="quiet"
                    >
                      {p.platformRole === "MEMBER" ? "Make moderator" : "Remove as moderator"}
                    </ActionButton>
                  )}
              </PersonRow>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
