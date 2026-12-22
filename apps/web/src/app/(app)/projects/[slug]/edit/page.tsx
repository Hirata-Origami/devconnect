import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/action-form";
import { card, title } from "@/components/ui";
import { getProjectFor } from "@/server/projects/queries";
import { requireProfile } from "@/server/session";
import { updateProject } from "../../actions";
import { ProjectFields } from "../../project-fields";

export const metadata: Metadata = { title: "Edit project" };

export default async function EditProjectPage({ params }: PageProps<"/projects/[slug]/edit">) {
  const { profile } = await requireProfile();
  const { project, lead } = await getProjectFor(profile, (await params).slug);
  if (!lead) notFound();
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className={title}>Edit {project.title}</h1>
      <ActionForm
        action={updateProject}
        hidden={{ projectId: project.id }}
        className={`${card} flex flex-col gap-6`}
      >
        <ProjectFields project={project} teen={profile.ageBand === "TEEN"} />
        <Submit>Save changes</Submit>
      </ActionForm>
    </div>
  );
}
