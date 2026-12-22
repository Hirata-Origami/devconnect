import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NavLink } from "@/components/nav-link";
import { title } from "@/components/ui";
import { isStaff, requireProfile } from "@/server/session";

export const metadata: Metadata = { title: "Moderation" };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { profile } = await requireProfile();
  if (!isStaff(profile)) notFound();
  return (
    <div className="flex flex-col gap-6">
      <h1 className={title}>Moderation</h1>
      <nav aria-label="Moderation" className="flex gap-1">
        <NavLink href="/admin" exact>
          Reports
        </NavLink>
        <NavLink href="/admin/people">Accounts</NavLink>
        <NavLink href="/admin/log">Log</NavLink>
      </nav>
      {children}
    </div>
  );
}
