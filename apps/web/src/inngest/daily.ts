import { getDb } from "@devconnect/db";
import { cron } from "inngest";
import { isEnabled, requireEnv } from "@/env/server";
import { digestEmail } from "@/server/digest";
import { inngest } from "./client";

/** Birthdays, expired suspensions and rows that have served their purpose. */
export const dailyUpkeep = inngest.createFunction(
  { id: "daily-upkeep", triggers: [cron("5 0 * * *")] },
  async ({ step }) => {
    const db = getDb();
    const grownUp = await step.run("turn-18", async () => {
      const cutoff = new Date();
      cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 18);
      const { count } = await db.profile.updateMany({
        where: { ageBand: "TEEN", birthDate: { lte: cutoff } },
        data: { ageBand: "ADULT" },
      });
      return count;
    });
    const reinstated = await step.run("end-suspensions", async () => {
      const { count } = await db.profile.updateMany({
        where: { accountStatus: "SUSPENDED", suspendedUntil: { lte: new Date() } },
        data: { accountStatus: "ACTIVE", suspendedUntil: null },
      });
      return count;
    });
    await step.run("clean-up", async () => {
      const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
      await db.rateLimit.deleteMany({ where: { expiresAt: { lt: daysAgo(1) } } });
      await db.webhookDelivery.deleteMany({ where: { receivedAt: { lt: daysAgo(30) } } });
      await db.notification.deleteMany({ where: { createdAt: { lt: daysAgo(180) } } });
    });
    return { grownUp, reinstated };
  },
);

const BATCH = 50;

/** One email a day to people with unread notices who haven't turned it off. */
export const dailyDigest = inngest.createFunction(
  { id: "daily-digest", triggers: [cron("0 7 * * *")], concurrency: { limit: 1 } },
  async ({ step }) => {
    if (!isEnabled("email")) return { skipped: "email isn't configured" };
    const recipients = await step.run("find-recipients", async () => {
      const rows = await getDb().notification.findMany({
        where: {
          readAt: null,
          emailedAt: null,
          recipient: { emailDigest: true, accountStatus: "ACTIVE" },
        },
        distinct: ["recipientId"],
        select: { recipientId: true },
      });
      return rows.map((r) => r.recipientId);
    });
    let sent = 0;
    for (let i = 0; i < recipients.length; i += BATCH) {
      sent += await step.run(`send-${i / BATCH}`, () =>
        sendDigests(recipients.slice(i, i + BATCH)),
      );
    }
    return { sent };
  },
);

async function sendDigests(profileIds: string[]): Promise<number> {
  const env = requireEnv("email");
  const appUrl = requireEnv("core").NEXT_PUBLIC_APP_URL;
  const db = getDb();
  const people = await db.$queryRaw<{ id: string; displayName: string; email: string | null }[]>`
    SELECT p.id, p."displayName", u.email FROM app."Profile" p JOIN auth.users u ON u.id = p.id
    WHERE p.id = ANY(${profileIds}::uuid[])`;
  let sent = 0;
  for (const person of people) {
    if (!person.email) continue;
    const notices = await db.notification.findMany({
      where: { recipientId: person.id, readAt: null, emailedAt: null },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { actor: { select: { displayName: true } } },
    });
    if (notices.length === 0) continue; // sent before a retry
    const mail = digestEmail(
      person.displayName,
      notices.map((n) => ({ actor: n.actor?.displayName ?? null, text: n.text, href: n.href })),
      appUrl,
    );
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        "content-type": "application/json",
        "idempotency-key": `digest-${person.id}-${notices[0]!.id}`,
      },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: person.email, ...mail }),
    });
    if (res.status === 429) throw new Error("Resend rate limit"); // the step retries; done ones are skipped
    if (!res.ok) {
      console.error("Digest email refused", res.status);
      continue;
    }
    await db.notification.updateMany({
      where: { id: { in: notices.map((n) => n.id) } },
      data: { emailedAt: new Date() },
    });
    sent++;
  }
  return sent;
}
