import type { Metadata } from "next";
import { DocumentPage } from "@/components/document-page";
import { ADULT_AGE, MIN_AGE } from "@/server/age";
import { isAdultsOnly } from "@/server/platform";

export const metadata: Metadata = { title: "Community rules" };

export default function RulesPage() {
  return (
    <DocumentPage
      title="Community rules"
      sections={[
        {
          heading: "Build with people, not at them",
          body: [
            "Criticise code and ideas as hard as you like. Don't insult, threaten, stalk or pile on people.",
            "No slurs and no attacks on people for who they are.",
          ],
        },
        {
          heading: "Keep minors safe",
          body: [
            `${isAdultsOnly() ? `Members must be ${ADULT_AGE} or older.` : `Members can be as young as ${MIN_AGE}.`} Sexual content isn't allowed anywhere, and anything that endangers a minor leads to a ban and, where the law asks for it, a report to the authorities.`,
            "Adults can't message or invite members under 18 they aren't connected with. The one shared place is a team's chat, which the whole team can read. Don't use it, or anything else, to get around this.",
          ],
        },
        {
          heading: "Be who you say you are",
          body: [
            "Don't pretend to be someone else, claim work you didn't do, or trade reviews and vouches.",
            "Say up front whether a seat is paid. No scams, no spam, no unpaid work dressed up as a trial.",
          ],
        },
        {
          heading: "Protect other people's secrets",
          body: ["Don't post passwords, keys, private code or anyone's personal details."],
        },
        {
          heading: "What happens when someone breaks a rule",
          body: [
            "You can report any profile, project, Page, post, comment, review or message. A person looks at each report. They can remove content, warn, suspend for a week, or ban. Every decision is logged.",
            "Public posts by adults may also be checked by an AI model, which can hide something until a person has looked at it.",
          ],
        },
      ]}
    />
  );
}
