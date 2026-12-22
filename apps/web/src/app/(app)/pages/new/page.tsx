import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/action-form";
import { card, title } from "@/components/ui";
import { requireProfile } from "@/server/session";
import { createPage } from "../actions";
import { PageFields } from "../page-fields";

export const metadata: Metadata = { title: "Create a Page" };

export default async function NewPagePage() {
  await requireProfile();
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className={title}>Create a Page</h1>
      <ActionForm action={createPage} className={`${card} flex flex-col gap-6`}>
        <PageFields />
        <Submit>Create Page</Submit>
      </ActionForm>
    </div>
  );
}
