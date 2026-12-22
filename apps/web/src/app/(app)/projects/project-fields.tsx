import { SelectField, TextArea, TextField } from "@/components/action-form";
import { COMPENSATION, STAGE, WORK_MODE } from "@/server/projects/labels";

export interface ProjectDefaults {
  title: string;
  pitch: string;
  description: string;
  stack: string[];
  stage: string;
  compensation: string;
  workMode: string;
  location: string | null;
  hoursPerWeek: number | null;
  repoUrl: string | null;
}

export function ProjectFields({ project, teen }: { project?: ProjectDefaults; teen: boolean }) {
  const pay: Record<string, string> = { ...COMPENSATION };
  if (teen) delete pay.PAID;
  return (
    <>
      <TextField name="title" label="Project name" defaultValue={project?.title} maxLength={80} />
      <TextField
        name="pitch"
        label="In one line"
        hint="What it is and who it's for."
        defaultValue={project?.pitch}
        maxLength={160}
      />
      <TextArea
        name="description"
        label="What are you building?"
        hint="Why it matters, where it stands, what the next month looks like."
        defaultValue={project?.description}
        rows={7}
        maxLength={6000}
      />
      <TextField
        name="stack"
        label="Tools and technologies"
        hint="Separate with commas: next.js, figma, postgresql"
        defaultValue={project?.stack.join(", ")}
      />
      <div className="grid gap-5 sm:grid-cols-3">
        <SelectField
          name="stage"
          label="Stage"
          options={STAGE}
          defaultValue={project?.stage ?? "IDEA"}
        />
        <SelectField
          name="compensation"
          label="Pay"
          options={pay}
          defaultValue={project?.compensation ?? "UNPAID"}
        />
        <SelectField
          name="workMode"
          label="Where"
          options={WORK_MODE}
          defaultValue={project?.workMode ?? "REMOTE"}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="hoursPerWeek"
          label="Hours a week (optional)"
          type="number"
          defaultValue={project?.hoursPerWeek}
        />
        <TextField
          name="location"
          label="City or time zone (optional)"
          defaultValue={project?.location}
        />
      </div>
      <TextField
        name="repoUrl"
        label="Repository link (optional)"
        type="url"
        defaultValue={project?.repoUrl}
      />
    </>
  );
}
