import { getDb } from "@devconnect/db";
import type { Metadata } from "next";
import Link from "next/link";
import { button, card, title } from "@/components/ui";
import { blockedIds } from "@/server/people/relations";
import { requireProfile } from "@/server/session";

export const metadata: Metadata = { title: "Pages" };

export default async function PagesPage() {
  const { profile } = await requireProfile();
  const pages = await getDb().page.findMany({
    where: {
      hiddenAt: null,
      owner: { accountStatus: { not: "BANNED" } },
      ownerId: { notIn: await blockedIds(profile.id) },
    },
    include: { _count: { select: { followers: true } } },
    orderBy: { followers: { _count: "desc" } },
    take: 60,
  });
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className={title}>Pages</h1>
          <p className="text-ink-quiet">
            Communities, open source projects and companies you can follow.
          </p>
        </div>
        <Link href="/pages/new" className={button.primary}>
          Create a Page
        </Link>
      </div>
      <section className={card} aria-label="All Pages">
        {pages.length > 0 ? (
          <ul className="divide-line divide-y">
            {pages.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0">
                <Link href={`/pages/${p.slug}`} className="font-semibold hover:underline">
                  {p.name}
                </Link>
                <p className="line-clamp-2 max-w-prose leading-relaxed">{p.about}</p>
                <p className="text-ink-quiet text-sm">
                  {p._count.followers} {p._count.followers === 1 ? "follower" : "followers"}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-quiet">No Pages yet. Create the first one for your community.</p>
        )}
      </section>
    </div>
  );
}
