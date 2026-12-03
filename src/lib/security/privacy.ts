import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { connectDb } from "../db/connect";
import { PrivacyRevealModel } from "../db/models";
import type { Session } from "../types";

/**
 * Merchant data privacy in the super admin portal.
 *
 * Merchant business data (product titles, images, prices and stock; order items, amounts and customer
 * details; shopper accounts; discount codes; per-store revenue; store contact details) is never sent to
 * the super admin's browser in plain form. Pages show a lock and a short fingerprint instead
 * (the same value always gets the same fingerprint, so repeats are recognisable without being readable).
 *
 * Values that a form must send back to the server (e.g. which discount code to switch off) are
 * encrypted with AES-256-GCM and only decrypted inside Server Actions.
 *
 * A super admin can reveal ONE store's data for REVEAL_MINUTES with a written reason. The permission
 * belongs to that sign-in session only, is stored in MongoDB ("privacyreveals", deleted automatically
 * when it expires) and every reveal is written to the audit log.
 *
 * The keys are derived from SESSION_SECRET, so no extra setting is needed.
 */
export const REVEAL_MINUTES = 15;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set (32+ characters)");
    return "dev-only-secret-change-me-dev-only-secret";
  }
  return s;
}
// Separate keys for encryption and fingerprints, both derived from the server secret.
const encKey = () => createHash("sha256").update(`ind2b:superadmin-privacy:enc:${secret()}`).digest();
const fpKey = () => createHash("sha256").update(`ind2b:superadmin-privacy:fp:${secret()}`).digest();

/** AES-256-GCM: "enc." + base64url(iv | tag | ciphertext). A fresh random IV every time. */
export function encryptValue(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `enc.${Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64url")}`;
}

/** The plain value, or null when the token is malformed or was not made with this server's key. */
export function decryptValue(token: string): string | null {
  try {
    if (!token.startsWith("enc.")) return null;
    const raw = Buffer.from(token.slice(4), "base64url");
    if (raw.length < 29) return null;
    const d = createDecipheriv("aes-256-gcm", encKey(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Short keyed fingerprint (HMAC-SHA256): not reversible, identical for identical values. */
export function fingerprint(value: unknown): string {
  return createHmac("sha256", fpKey()).update(String(value ?? "").trim().toLowerCase()).digest("hex").slice(0, 6);
}

/* ------------------------------------------------------------------ reveal permissions */
type WithSid = Session & { sid: string };

/** Store IDs whose data this super admin session may currently see in plain form. */
export async function revealedStoreIds(session: WithSid): Promise<Set<string>> {
  await connectDb();
  const rows = await PrivacyRevealModel.find({ sid: session.sid, expiresAt: { $gt: new Date() } }, { storeId: 1 }).lean();
  return new Set(rows.map((r) => r.storeId));
}

/** The active reveal for one store in this session, if any. */
export async function activeReveal(session: WithSid, storeId: string) {
  await connectDb();
  const r = await PrivacyRevealModel.findOne({ sid: session.sid, storeId: String(storeId), expiresAt: { $gt: new Date() } }).sort({ expiresAt: -1 }).lean();
  return r ? { reason: r.reason, expiresAt: r.expiresAt.toISOString() } : null;
}

export async function revealStore(session: WithSid, storeId: string, reason: string) {
  await connectDb();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + REVEAL_MINUTES * 60_000);
  await PrivacyRevealModel.deleteMany({ sid: session.sid, storeId: String(storeId) });
  await PrivacyRevealModel.create({ _id: `prv_${randomBytes(12).toString("base64url")}`, sid: session.sid, actorId: session.userId, storeId: String(storeId), reason, createdAt: now, expiresAt });
  return { expiresAt: expiresAt.toISOString() };
}

export async function hideStore(session: WithSid, storeId: string) {
  await connectDb();
  await PrivacyRevealModel.deleteMany({ sid: session.sid, storeId: String(storeId) });
}

/* ------------------------------------------------------------------ audit log */
/** Audit actions whose details contain merchant business data. */
const MERCHANT_DATA_ACTION = /^(product|order|discount)\.|^store\.profile_edited$/;
/** Detail fields that hold merchant business data (store name, IDs and statuses stay readable). */
const MERCHANT_DATA_KEYS = new Set(["title", "email", "phone", "address", "gstin", "customer", "code", "state"]);

/** Audit detail with merchant data replaced by "[encrypted]" (also for entries written before this change). */
export function redactAuditDetail(action: string, detail: unknown): unknown {
  if (!detail || typeof detail !== "object" || !MERCHANT_DATA_ACTION.test(action)) return detail;
  return Object.fromEntries(Object.entries(detail as Record<string, unknown>).map(([k, v]) => [k, MERCHANT_DATA_KEYS.has(k) && v !== undefined && v !== "" ? "[encrypted]" : v]));
}

/** Discount audit targets are "<storeId>:<CODE>": the code part is hidden. */
export function redactAuditTarget(action: string, target: string): string {
  if (action.startsWith("discount.")) {
    const i = target.indexOf(":");
    if (i > 0 && !target.slice(i + 1).startsWith("#")) return `${target.slice(0, i)}:#${fingerprint(target.slice(i + 1))}`;
  }
  return target;
}
