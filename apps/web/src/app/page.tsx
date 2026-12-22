import Link from "next/link";
import { button } from "@/components/ui";

function OpenSeat({ role, detail }: { role: string; detail: string }) {
  return (
    <li className="flex flex-col items-center gap-2 text-center">
      <span
        aria-hidden="true"
        className="border-seat bg-seat-soft grid size-16 place-items-center rounded-full border-[3px] border-dashed"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </span>
      <span className="text-sm leading-tight font-semibold">
        {role}
        <span className="text-ink-quiet block font-normal">{detail}</span>
      </span>
    </li>
  );
}

function Member({
  initials,
  name,
  role,
  tone,
}: {
  initials: string;
  name: string;
  role: string;
  tone: string;
}) {
  return (
    <li className="flex flex-col items-center gap-2 text-center">
      <span
        aria-hidden="true"
        className={`font-display grid size-16 place-items-center rounded-full text-xl font-extrabold text-white ${tone}`}
      >
        {initials}
      </span>
      <span className="text-sm leading-tight">
        {name}
        <span className="text-ink-quiet block">{role}</span>
      </span>
    </li>
  );
}

export default function Home() {
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 py-16 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:px-10">
      <section className="flex flex-col gap-6">
        <p className="font-display text-2xl font-extrabold tracking-tight">devconnect</p>
        <h1 className="font-display text-display font-extrabold text-balance">
          Find the people to build it with
        </h1>
        <p className="text-ink-quiet max-w-prose text-lg leading-relaxed">
          Post a project and show which seats are open. Link your GitHub and your profile shows what
          you have actually built. Every suggestion tells you why.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/login" className={button.primary}>
            Sign in or create an account
          </Link>
          <span className="text-ink-quiet text-sm">Early beta</span>
        </div>
        <p className="text-ink-quiet flex gap-5 text-sm">
          <Link href="/rules" className="underline underline-offset-4">
            Community rules
          </Link>
          <Link href="/privacy" className="underline underline-offset-4">
            Privacy
          </Link>
        </p>
      </section>

      <section
        aria-labelledby="example-project"
        className="bg-surface rounded-card flex flex-col gap-6 p-8 shadow-[0_1px_0_var(--line-strong)]"
      >
        <div className="flex flex-col gap-2">
          <p className="text-ink-quiet text-sm">Example project</p>
          <h2 id="example-project" className="font-display text-title font-extrabold">
            Tidewatch
          </h2>
          <p className="text-ink-quiet leading-relaxed">
            Offline-first field notes for coastal ecologists. Syncs when the boat is back in range.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">Seats: 3 filled, 2 open</h3>
          <ul className="grid grid-cols-3 gap-4 sm:grid-cols-5">
            <Member initials="LM" name="Leah" role="Product" tone="bg-[var(--indigo-600)]" />
            <Member initials="RK" name="Ravi" role="Backend" tone="bg-joined" />
            <Member initials="SA" name="Sofia" role="Biologist" tone="bg-[var(--indigo-500)]" />
            <OpenSeat role="React Native" detail="offline sync" />
            <OpenSeat role="Designer" detail="field research" />
          </ul>
        </div>
      </section>
    </main>
  );
}
