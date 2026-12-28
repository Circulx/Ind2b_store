import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Secret that protects /api/cron/plugin-jobs. CRON_SECRET when set (Vercel Cron sends it as
 * "Authorization: Bearer <CRON_SECRET>"); otherwise derived from SESSION_SECRET, so the in-process
 * ticker works without extra configuration. Not "server-only": src/instrumentation.ts imports it.
 */
export function cronToken() {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const base = process.env.SESSION_SECRET || "dev-only-secret-change-me-dev-only-secret";
  return createHmac("sha256", base).update("ind2b:plugin-jobs").digest("base64url");
}

export function isCronRequest(headers: Headers) {
  const got = Buffer.from((headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(cronToken());
  return got.length === want.length && timingSafeEqual(got, want);
}
