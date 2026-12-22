import Link from "next/link";
import { Avatar, type PersonLook } from "./avatar";

/** The brand's one bold gesture: a dashed ring where a person is missing. */
export function SeatRing({ size = "lg" }: { size?: "sm" | "md" | "lg" }) {
  const box = { sm: "size-9 border-2", md: "size-12 border-[3px]", lg: "size-16 border-[3px]" }[
    size
  ];
  return (
    <span
      aria-hidden="true"
      className={`border-seat bg-seat-soft grid flex-none place-items-center rounded-full border-dashed ${box}`}
    >
      <svg
        className="size-2/5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
    </span>
  );
}

export interface SeatsData {
  members: { id: string; title: string; profile: PersonLook & { handle: string } }[];
  open: { id: string; role: string; skills: string[] }[];
}

export function seatCount({ members, open }: SeatsData): string {
  return `Seats: ${members.length} filled, ${open.length} open`;
}

/** Who is building and which roles are still missing, in one row. */
export function SeatsRow({ members, open }: SeatsData) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-6">
      {members.map((m) => (
        <li key={m.id} className="flex w-20 flex-col items-center gap-2 text-center">
          <Avatar person={m.profile} size="lg" />
          <span className="text-sm leading-tight break-words">
            <Link href={`/u/${m.profile.handle}`} className="font-semibold hover:underline">
              {m.profile.displayName}
            </Link>
            <span className="text-ink-quiet block">{m.title}</span>
          </span>
        </li>
      ))}
      {open.map((s) => (
        <li key={s.id} className="flex w-20 flex-col items-center gap-2 text-center">
          <SeatRing />
          <span className="text-sm leading-tight font-semibold break-words">
            {s.role}
            <span className="text-ink-quiet block font-normal">
              {s.skills.slice(0, 2).join(", ") || "open"}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
