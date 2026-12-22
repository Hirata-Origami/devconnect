import { TextArea, TextField } from "@/components/action-form";

export function PageFields({
  page,
}: {
  page?: { name: string; about: string; websiteUrl: string | null };
}) {
  return (
    <>
      <TextField name="name" label="Name" defaultValue={page?.name} maxLength={60} />
      <TextArea name="about" label="What's it about?" defaultValue={page?.about} maxLength={2000} />
      <TextField
        name="websiteUrl"
        label="Website (optional)"
        type="url"
        defaultValue={page?.websiteUrl}
      />
    </>
  );
}
