import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ProjectList } from "@/components/project-list";
import { button, card, field, title } from "@/components/ui";
import { COMPENSATION, STAGE, WORK_MODE, keysOf } from "@/server/projects/labels";
import { searchProjects } from "@/server/projects/queries";
import { requireProfile } from "@/server/session";

export const metadata: Metadata = { title: "Projects" };

const text = z.string().trim().max(60).optional().catch(undefined);
const filters = z.object({
  q: text,
  role: text,
  stage: z.enum(keysOf(STAGE)).optional().catch(undefined),
  pay: z.enum(keysOf(COMPENSATION)).optional().catch(undefined),
  mode: z.enum(keysOf(WORK_MODE)).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(200).catch(1),
});

function Select({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value?: string;
  options: Record<string, string>;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={field.label}>{label}</span>
      <select name={name} defaultValue={value ?? ""} className={field.input}>
        <option value="">Any</option>
        {Object.entries(options).map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const { profile } = await requireProfile();
  const f = filters.parse(await searchParams);
  const { projects, hasMore } = await searchProjects(profile, f);
  const next = new URLSearchParams(
    Object.entries({ ...f, page: String(f.page + 1) }).filter((e): e is [string, string] => !!e[1]),
  );
  const pay: Record<string, string> = { ...COMPENSATION };
  if (profile.ageBand === "TEEN") delete pay.PAID;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className={title}>Projects with open seats</h1>
        <Link href="/projects/new" className={button.primary}>
          Start a project
        </Link>
      </div>
      <form className="grid grid-cols-2 items-end gap-4 md:grid-cols-6" role="search">
        <label className="col-span-2 flex flex-col gap-1.5">
          <span className={field.label}>Name or technology</span>
          <input name="q" type="search" defaultValue={f.q} className={field.input} />
        </label>
        <label className="col-span-2 flex flex-col gap-1.5 md:col-span-1">
          <span className={field.label}>Open role</span>
          <input name="role" defaultValue={f.role} placeholder="designer" className={field.input} />
        </label>
        <Select name="stage" label="Stage" value={f.stage} options={STAGE} />
        <Select name="pay" label="Pay" value={f.pay} options={pay} />
        <Select name="mode" label="Where" value={f.mode} options={WORK_MODE} />
        <button className={`${button.secondary} col-span-2 md:col-span-1 md:col-start-6`}>
          Search
        </button>
      </form>
      <section className={card} aria-label="Results">
        {projects.length > 0 ? (
          <ProjectList projects={projects} />
        ) : (
          <p className="text-ink-quiet leading-relaxed">
            No projects match. Loosen a filter, or start the one you were hoping to find.
          </p>
        )}
      </section>
      {hasMore && (
        <Link href={`/projects?${next}`} className={`${button.secondary} self-center`}>
          Next page
        </Link>
      )}
    </div>
  );
}
