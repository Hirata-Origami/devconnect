import type { Metadata } from "next";
import { ActionForm, SelectField, Submit, TextArea } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { card, title } from "@/components/ui";
import { reviewsToWrite } from "@/server/people/reputation";
import { requireProfile } from "@/server/session";
import { writeReview } from "../actions";

export const metadata: Metadata = { title: "Review teammates" };

export default async function ReviewsPage() {
  const { profile } = await requireProfile();
  const list = await reviewsToWrite(profile);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className={title}>Review teammates</h1>
        <p className="text-ink-quiet leading-relaxed">
          Reviews stay sealed until you&apos;ve both written one, or two weeks have passed. Then
          they show on the profile with your name.
        </p>
      </div>
      {list.length === 0 && (
        <p className={card}>
          Nobody left to review. Once you&apos;ve been on a team with someone, they show up here.
        </p>
      )}
      {list.map(({ project, person, title: role, waiting }) => (
        <section key={`${project.id}:${person.id}`} className={`${card} flex flex-col gap-5`}>
          <div className="flex items-center gap-3">
            <Avatar person={person} />
            <div>
              <h2 className="font-semibold">{person.displayName}</h2>
              <p className="text-ink-quiet text-sm">
                {role} on {project.title}
                {waiting && ". Their review of you is waiting for yours."}
              </p>
            </div>
          </div>
          <ActionForm
            action={writeReview}
            hidden={{ projectId: project.id, toId: person.id }}
            quiet
          >
            <SelectField
              name="wouldBuildAgain"
              label="Would you build with them again?"
              options={{ "": "Pick one", yes: "Yes", no: "No" }}
            />
            <TextArea
              name="body"
              label="What were they like to work with?"
              hint="Something they did, and what it changed."
              maxLength={1000}
            />
            <Submit className="self-start">Save review</Submit>
          </ActionForm>
        </section>
      ))}
    </div>
  );
}
