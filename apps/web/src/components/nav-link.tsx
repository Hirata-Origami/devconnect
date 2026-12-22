"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({
  href,
  exact = false,
  children,
}: {
  href: string;
  /** Only this page counts as "here", not the ones below it. */
  exact?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const here = pathname === href || (!exact && pathname.startsWith(`${href}/`));
  return (
    <Link
      href={href}
      aria-current={here ? "page" : undefined}
      className={`rounded-control flex min-h-11 items-center justify-center gap-2 px-3 text-sm font-semibold max-md:flex-col max-md:gap-0.5 max-md:py-2 max-md:text-xs md:[&_svg]:hidden ${
        here ? "text-ink md:bg-canvas" : "text-ink-quiet hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}
