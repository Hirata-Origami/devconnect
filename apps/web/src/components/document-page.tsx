import Link from "next/link";

/** Shared frame for the rules and privacy pages, readable without an account. */
export function DocumentPage({
  title,
  sections,
}: {
  title: string;
  sections: { heading: string; body: React.ReactNode[] }[];
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-12">
      <Link href="/" className="font-display text-xl font-extrabold tracking-tight">
        devconnect
      </Link>
      <h1 className="font-display text-title font-extrabold text-balance">{title}</h1>
      {sections.map((s) => (
        <section key={s.heading} className="flex flex-col gap-3 leading-relaxed">
          <h2 className="text-heading font-semibold">{s.heading}</h2>
          {s.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </section>
      ))}
    </main>
  );
}
