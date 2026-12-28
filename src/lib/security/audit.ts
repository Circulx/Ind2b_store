import "server-only";
import { connectDb } from "../db/connect";
import { AuditLogModel } from "../db/models";
import type { Session } from "../types";
import { redactAuditDetail, redactAuditTarget } from "./privacy";

/** Every admin decision is written to the append-only audit log with the admin's identity. */
export async function audit(session: Session, action: string, target: string, detail?: Record<string, unknown>) {
  await connectDb();
  await AuditLogModel.create({ at: new Date(), actorId: session.userId, actorName: session.name, action, target, detail });
}

/**
 * What a store owner (admin or merchant) changed in their store, for the super admin's live activity.
 * Never include product titles, customer details, codes or amounts: ids and statuses only.
 * A logging problem must not undo or block the owner's work, so errors are only printed.
 */
export async function auditOwner(session: Session, action: string, storeId: string, detail: Record<string, unknown> = {}) {
  try { await audit(session, `owner.${action}`, storeId, { ...detail, role: session.role }); } catch (e) { console.error("[audit]", e); }
}

export async function recentAudit(limit = 20) {
  await connectDb();
  const rows = await AuditLogModel.find().sort({ at: -1 }).limit(limit).lean();
  return rows.map((r) => ({ id: String(r._id), at: (r.at as Date).toISOString(), actorName: String(r.actorName ?? ""), action: String(r.action ?? ""), target: redactAuditTarget(String(r.action ?? ""), String(r.target ?? "")) }));
}

const TIMELINE: Record<string, (d: Record<string, unknown>) => string> = {
  "owner.design_published": (d) => `Published design version ${d.version ?? ""}`.trim(),
  "owner.design_restored": (d) => `Loaded version ${d.version ?? ""} into the editor`,
  "owner.store_launched": () => "Launched the store",
  "owner.template_applied": () => "Loaded a new template",
  "owner.domain_connected": () => "Connected a custom domain",
  "owner.domain_removed": () => "Removed the custom domain",
  "owner.plan_changed": (d) => `Changed plan from ${d.from ?? "?"} to ${d.to ?? "?"}`,
  "store.created": () => "Store created by IND2B",
  "store.suspend": () => "Suspended by IND2B",
  "store.restore": () => "Restored by IND2B",
  "store.status_changed": (d) => `Status changed from ${d.from ?? "?"} to ${d.to ?? "?"} by IND2B`,
  "store.plan_changed": (d) => `Plan changed to ${d.to ?? d.plan ?? "?"} by IND2B`,
  "store.domain_verify": () => "Custom domain verified by IND2B",
  "store.domain_unverify": () => "Custom domain set back to pending by IND2B",
  "store.domain_remove": () => "Custom domain removed by IND2B",
  "store.theme_rollback": (d) => `Design rolled back to version ${d.version ?? ""} by IND2B`,
  "store.theme_restore_draft": (d) => `Version ${d.version ?? ""} loaded as draft by IND2B`,
  "store.owner_transferred": () => "Ownership transferred by IND2B",
  "store.app_install": (d) => `Plugin ${d.appId ?? ""} installed by IND2B`,
  "store.app_uninstall": (d) => `Plugin ${d.appId ?? ""} removed by IND2B`,
  "owner.plugin_installed": (d) => `Installed plugin ${d.appId ?? ""}`,
  "owner.plugin_removed": (d) => `Removed plugin ${d.appId ?? ""}`,
  "owner.kyc_submitted": () => "Submitted KYC documents",
  "kyc.approve": () => "KYC approved by IND2B",
  "kyc.reject": () => "KYC rejected by IND2B",
  "kyc.reset": () => "KYC reset by IND2B",
};
/** The store's key moments (launch, publishes, domain, plan, status), newest first, for the super admin store page. */
export async function storeTimeline(storeId: string, limit = 40) {
  await connectDb();
  const rows = await AuditLogModel.find({ target: storeId, action: { $in: Object.keys(TIMELINE) } }).sort({ at: -1 }).limit(Math.min(limit, 200)).lean();
  return rows.map((r) => {
    const action = String(r.action ?? "");
    const detail = (redactAuditDetail(action, r.detail) ?? {}) as Record<string, unknown>;
    return { id: String(r._id), at: (r.at as Date).toISOString(), actorName: String(r.actorName ?? ""), text: TIMELINE[action]!(detail) };
  });
}

/** Full audit log for super admins, newest first, optionally filtered by action, target or admin name.
 *  Merchant business data inside entries (product titles, customer details, discount codes, store contact
 *  details) is shown as "[encrypted]" (see lib/security/privacy.ts). */
export async function listAudit(opts: { q?: string; limit?: number } = {}) {
  await connectDb();
  const q = opts.q?.trim().slice(0, 100);
  const rx = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
  const rows = await AuditLogModel.find(rx ? { $or: [{ action: rx }, { target: rx }, { actorName: rx }, { actorId: rx }] } : {})
    .sort({ at: -1 }).limit(Math.min(opts.limit ?? 200, 1000)).lean();
  return rows.map((r) => ({
    id: String(r._id), at: (r.at as Date).toISOString(), actorId: String(r.actorId ?? ""), actorName: String(r.actorName ?? ""),
    action: String(r.action ?? ""), target: redactAuditTarget(String(r.action ?? ""), String(r.target ?? "")),
    detail: r.detail ? JSON.stringify(redactAuditDetail(String(r.action ?? ""), r.detail)).slice(0, 300) : "",
  }));
}
