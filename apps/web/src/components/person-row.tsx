import Link from "next/link";
import { Avatar, type PersonLook } from "./avatar";

export interface RowPerson extends PersonLook {
  handle: string;
  headline?: string | null;
  roles?: string[];
}

/** One person in a list: who they are, why they're here, and what you can do. */
export function PersonRow({
  person,
  reason,
  children,
}: {
  person: RowPerson;
  reason?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-start gap-4 py-4 first:pt-0 last:pb-0">
      <Avatar person={person} />
      <div className="min-w-40 flex-1 basis-60">
        <Link href={`/u/${person.handle}`} className="font-semibold hover:underline">
          {person.displayName}
        </Link>
        {(person.headline || !!person.roles?.length) && (
          <p className="text-ink-quiet text-sm leading-relaxed">
            {person.headline || person.roles?.join(", ")}
          </p>
        )}
        {reason && <p className="mt-1 text-sm leading-relaxed italic">{reason}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </li>
  );
}
