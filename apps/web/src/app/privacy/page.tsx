import type { Metadata } from "next";
import { DocumentPage } from "@/components/document-page";

export const metadata: Metadata = { title: "What we keep and why" };

export default function PrivacyPage() {
  return (
    <DocumentPage
      title="What we keep and why"
      sections={[
        {
          heading: "What you give us",
          body: [
            "Your email address and the name from the account you sign in with, and whatever you write: your profile, projects, posts, comments, reviews and messages.",
            "Your date of birth. Only you ever see it. We use it to apply the protections for members under 18, and to lift them on your 18th birthday.",
          ],
        },
        {
          heading: "What we read from GitHub",
          body: [
            "Only if you link GitHub, and only the repositories you pick. We read languages, dependency files and how much of the work is yours, and turn that into skills on your profile.",
            "We never store your code. The names of private repositories are never shown to anyone, and nothing from your repositories is sent to an AI service.",
          ],
        },
        {
          heading: "Who sees what",
          body: [
            "Your profile, projects and posts are visible to signed-in members. Messages are visible to the people in the conversation. If someone reports a message, moderators can read that message.",
            "If you're under 18, adults you aren't connected with can't find you in search or suggestions, and don't see your location, time zone or links. People on your team see your name there and can write in the team chat.",
          ],
        },
        {
          heading: "AI checks",
          body: [
            "Public posts, comments, projects and Pages written by adults may be sent to an AI provider to spot content that breaks the rules. We never send anything written by members under 18, projects that have ever had a member under 18, or private messages.",
          ],
        },
        {
          heading: "Companies that process data for us",
          body: [
            "Supabase stores the database and handles sign-in. Vercel hosts the site. Inngest runs background jobs. If email is on, Resend sends it. Push notices go through your browser maker's service.",
            "We don't sell data, show ads or use tracking cookies.",
          ],
        },
        {
          heading: "Your choices",
          body: [
            "In settings you can download your data, turn off email and push, unlink repositories, and delete your account. Deleting removes your profile and everything attached to it straight away. Backups expire on our database provider's schedule.",
          ],
        },
      ]}
    />
  );
}
