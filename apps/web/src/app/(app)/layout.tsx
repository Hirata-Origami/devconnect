import { getDb } from "@devconnect/db";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { LiveUpdates } from "@/components/live";
import { NavLink } from "@/components/nav-link";
import { unreadConversations } from "@/server/chat/service";
import { isStaff, requireProfile } from "@/server/session";

const ICONS = {
  feed: "M4 6h16M4 12h16M4 18h10",
  projects: "M12 5v14M5 12h14",
  people:
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M17 11.5a3 3 0 1 0-1-5.8M18 14.5a5.5 5.5 0 0 1 3.5 5.5",
  messages: "M4 5h16v11H9l-5 4z",
};

function Icon({ d }: { d: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function Count({ n, label }: { n: number; label: string }) {
  if (n === 0) return null;
  return (
    <span className="bg-seat text-on-seat rounded-chip px-1.5 text-xs font-semibold">
      {n > 99 ? "99+" : n}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

const Logo = () => (
  <Link href="/home" className="font-display text-xl font-extrabold tracking-tight">
    devconnect
  </Link>
);

async function Nav() {
  const { profile } = await requireProfile();
  const [chats, notices] = await Promise.all([
    unreadConversations(profile.id),
    getDb().notification.count({ where: { recipientId: profile.id, readAt: null } }),
  ]);
  const links = (
    <>
      <NavLink href="/home">
        <Icon d={ICONS.feed} />
        Feed
      </NavLink>
      <NavLink href="/projects">
        <Icon d={ICONS.projects} />
        Projects
      </NavLink>
      <NavLink href="/people">
        <Icon d={ICONS.people} />
        People
      </NavLink>
      <NavLink href="/messages">
        <Icon d={ICONS.messages} />
        <span className="flex items-center gap-1">
          Messages <Count n={chats} label="unread" />
        </span>
      </NavLink>
    </>
  );
  return (
    <>
      <LiveUpdates profileId={profile.id} />
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden flex-1 gap-1 md:flex">
          {links}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {isStaff(profile) && <NavLink href="/admin">Moderation</NavLink>}
          <NavLink href="/notifications">
            <span className="flex items-center gap-1">
              Notices <Count n={notices} label="unread" />
            </span>
          </NavLink>
          <Link href={`/u/${profile.handle}`} className="rounded-full" aria-label="Your profile">
            <Avatar person={profile} size="sm" />
          </Link>
        </div>
      </div>
      <nav
        aria-label="Main"
        className="border-line bg-surface fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {links}
      </nav>
    </>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="bg-primary text-on-primary rounded-control sr-only z-20 p-3 focus:not-sr-only focus:absolute"
      >
        Skip to content
      </a>
      <header className="bg-surface border-line border-b">
        <Suspense
          fallback={
            <div className="mx-auto flex h-16 w-full max-w-5xl items-center px-4 sm:px-6">
              <Logo />
            </div>
          }
        >
          <Nav />
        </Suspense>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pt-8 pb-28 sm:px-6 md:pb-16">
        <Suspense fallback={<p className="text-ink-quiet">Loading...</p>}>{children}</Suspense>
      </main>
    </>
  );
}
