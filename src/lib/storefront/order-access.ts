import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Guest and email links to view an order without signing in. */
export const ORDER_ACCESS_TTL_S = 90 * 24 * 60 * 60;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set (32+ characters)");
  return s || "dev-only-secret-change-me-dev-only-secret";
}

const sign = (storeId: string, orderId: string, exp: number) =>
  createHmac("sha256", secret()).update(`ind2b:order:${storeId}:${orderId}:${exp}`).digest("base64url");

export function orderAccessToken(storeId: string, orderId: string, ttlS = ORDER_ACCESS_TTL_S) {
  const exp = Math.floor(Date.now() / 1000) + ttlS;
  return `${exp}.${sign(storeId, orderId, exp)}`;
}

/** Seconds left while the token is valid for this store and order, or 0. */
export function orderAccessSecondsLeft(storeId: string, orderId: string, token: string | undefined | null) {
  const m = /^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token ?? "");
  if (!m) return 0;
  const exp = Number(m[1]);
  const left = exp - Math.floor(Date.now() / 1000);
  if (left <= 0 || left > ORDER_ACCESS_TTL_S) return 0;
  const got = Buffer.from(m[2]!), want = Buffer.from(sign(storeId, orderId, exp));
  return got.length === want.length && timingSafeEqual(got, want) ? left : 0;
}

export function orderViewPath(orderId: string, token: string) {
  return `/orders/${orderId}?t=${encodeURIComponent(token)}`;
}