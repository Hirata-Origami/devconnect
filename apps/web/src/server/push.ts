import "server-only";
import { getDb } from "@devconnect/db";
import { sendNotification } from "web-push";
import { isEnabled, requireEnv } from "@/env/server";

/** Browsers' own push services. Anything else would let someone aim our server at any URL. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^[\w.-]+\.push\.services\.mozilla\.com$/,
  /^[\w.-]+\.notify\.windows\.com$/,
  /^([\w-]+\.)?push\.apple\.com$/,
];

export function isPushEndpoint(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const url = new URL(endpoint);
  return (
    url.protocol === "https:" && url.port === "" && PUSH_HOSTS.some((h) => h.test(url.hostname))
  );
}

export async function sendPush(
  messages: { profileId: string; body: string; href: string }[],
): Promise<void> {
  if (!isEnabled("push") || messages.length === 0) return;
  const env = requireEnv("push");
  const db = getDb();
  const subscriptions = await db.pushSubscription.findMany({
    where: { profileId: { in: messages.map((m) => m.profileId) } },
  });
  const vapidDetails = {
    subject: env.VAPID_SUBJECT,
    publicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
  };
  const gone: string[] = [];
  await Promise.all(
    subscriptions.flatMap((s) =>
      messages
        .filter((m) => m.profileId === s.profileId)
        .map(async ({ body, href }) => {
          try {
            await sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify({ title: "DevConnect", body, href }),
              { vapidDetails, TTL: 86_400, timeout: 5000 },
            );
          } catch (error) {
            const status = (error as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) gone.push(s.id);
            else console.error("Push failed", status ?? String(error));
          }
        }),
    ),
  );
  if (gone.length) await db.pushSubscription.deleteMany({ where: { id: { in: gone } } });
}
