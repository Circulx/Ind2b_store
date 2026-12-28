import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Preview of a store that is not launched yet. The owner's dashboard hands out a signed link
 * (/preview?t=…); opening it stores the token in a cookie on the store's own host, because the
 * platform sign-in cookie is never sent to store addresses.
 */
export const PREVIEW_TTL_S = 7 * 24 * 60 * 60;
export const previewCookie = (storeId: string) => `pv_${storeId}`;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set (32+ characters)");
  return s || "dev-only-secret-change-me-dev-only-secret";
}
const sign = (storeId: string, exp: number) => createHmac("sha256", secret()).update(`ind2b:preview:${storeId}:${exp}`).digest("base64url");

export function previewToken(storeId: string, ttlS = PREVIEW_TTL_S) {
  const exp = Math.floor(Date.now() / 1000) + ttlS;
  return `${exp}.${sign(storeId, exp)}`;
}

/** Seconds the token is still valid for, or 0 when it is missing, expired or not for this store. */
export function previewSecondsLeft(storeId: string, token: string | undefined | null) {
  const m = /^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token ?? "");
  if (!m) return 0;
  const exp = Number(m[1]);
  const left = exp - Math.floor(Date.now() / 1000);
  if (left <= 0 || left > PREVIEW_TTL_S) return 0;
  const got = Buffer.from(m[2]!), want = Buffer.from(sign(storeId, exp));
  return got.length === want.length && timingSafeEqual(got, want) ? left : 0;
}
