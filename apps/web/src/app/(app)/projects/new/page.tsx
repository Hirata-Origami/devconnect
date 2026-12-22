import type { Metadata } from "next";
import { ActionForm, FieldError, Submit, TextField } from "@/components/action-form";
import { card, title } from "@/components/ui";
import { requireProfile } from "@/server/session";
import { createProject } from "../actions";
import { ProjectFields } from "../project-fields";
import { SeatEditor } from "./seat-editor";

export const metadata: Metadata = { title: "Start a project" };

export default async function NewProjectPage() {
  const { profile } = await requireProfile();
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className={title}>Start a project</h1>
      <ActionForm action={createProject} className={`${card} flex flex-col gap-6`}>
        <ProjectFields teen={profile.ageBand === "TEEN"} />
        <TextField
          name="myRole"
          label="What do you do on it?"
          defaultValue={profile.roles[0]}
          maxLength={40}
        />
        <SeatEditor />
        <FieldError name="seats" />
        <Submit>Publish project</Submit>
      </ActionForm>
    </div>
  );
}
