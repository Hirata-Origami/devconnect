import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Checks GitHub's X-Hub-Signature-256 header against the raw request body.
 * Must run on the exact bytes received, before any JSON parsing.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (!signatureHeader?.startsWith("sha256=") || !secret) return false;
  const expected = Buffer.from(
    `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`,
  );
  const received = Buffer.from(signatureHeader);
  return received.length === expected.length && timingSafeEqual(received, expected);
}
