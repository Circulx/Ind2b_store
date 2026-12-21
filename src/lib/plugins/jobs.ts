import "server-only";
import { randomBytes } from "node:crypto";
import { connectDb } from "../db/connect";
import { PluginActivityModel, PluginJobModel, type PluginActivityDoc, type PluginJobDoc, type PluginJobStatus } from "../db/models";

/**
 * Storage side of the plugin runtime: the job queue ("pluginjobs") and the activity log ("pluginactivities").
 * Plugin automations (src/lib/plugins/automations) call these; the runner lives in ./runtime.ts.
 * Every query filters on storeId.
 */

const DAY = 864e5;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type PluginJob = PluginJobDoc;
export type NewJob = { id: string; storeId: string; appId: string; kind: string; runAt: Date; payload?: Record<string, unknown> };

/**
 * Queues a job once: a second call with the same id does nothing (returns false).
 * `reschedule`: when the job is still waiting, move it to the new time instead.
 */
export async function scheduleJob(job: NewJob, opts: { reschedule?: boolean } = {}): Promise<boolean> {
  await connectDb();
  const now = new Date();
  if (opts.reschedule) {
    const res = await PluginJobModel.updateOne({ _id: job.id, storeId: job.storeId, status: "queued" }, { $set: { runAt: job.runAt, updatedAt: now, ...(job.payload ? { payload: job.payload } : {}) } });
    if (res.matchedCount > 0) return true;
  }
  try {
    await PluginJobModel.create({
      _id: job.id, storeId: job.storeId, appId: job.appId, kind: job.kind, runAt: job.runAt, status: "queued", attempts: 0,
      payload: job.payload ?? {}, createdAt: now, updatedAt: now, purgeAt: new Date(now.getTime() + 90 * DAY),
    });
    return true;
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return false;
    throw e;
  }
}

/** Cancels the waiting jobs whose id starts with `prefix` (e.g. every reminder of one cart). Returns how many. */
export async function cancelJobs(storeId: string, prefix: string, note: string) {
  await connectDb();
  const res = await PluginJobModel.updateMany(
    { storeId, _id: { $regex: `^${escapeRe(prefix)}` }, status: "queued" },
    { $set: { status: "cancelled", note, updatedAt: new Date() } },
  );
  return res.modifiedCount;
}

export type ActivityInput = Pick<PluginActivityDoc, "storeId" | "appId" | "type" | "text"> & Partial<Pick<PluginActivityDoc, "ref" | "email" | "amountPaise">>;

export async function logActivity(a: ActivityInput) {
  await connectDb();
  const now = new Date();
  await PluginActivityModel.create({ _id: `pa_${randomBytes(9).toString("base64url")}`, ...a, createdAt: now, purgeAt: new Date(now.getTime() + 180 * DAY) });
}

export async function hasActivity(storeId: string, appId: string, filter: { type: string | string[]; ref?: string; email?: string; since?: Date }) {
  await connectDb();
  return !!(await PluginActivityModel.exists({
    storeId, appId, type: Array.isArray(filter.type) ? { $in: filter.type } : filter.type,
    ...(filter.ref ? { ref: filter.ref } : {}), ...(filter.email ? { email: filter.email } : {}), ...(filter.since ? { createdAt: { $gte: filter.since } } : {}),
  }));
}

/* ================================================================ dashboard queries */
export type ActivityRow = { id: string; type: string; text: string; ref?: string; email?: string; amountPaise?: number; createdAt: string };
export type JobRow = { id: string; kind: string; runAt: string; status: PluginJobStatus; attempts: number; note?: string; payload: Record<string, unknown> };

export async function listActivity(storeId: string, appId: string, limit = 100): Promise<ActivityRow[]> {
  await connectDb();
  const rows = await PluginActivityModel.find({ storeId, appId }).sort({ createdAt: -1 }).limit(limit).lean();
  return rows.map((r) => ({ id: r._id, type: r.type, text: r.text, ref: r.ref, email: r.email, amountPaise: r.amountPaise, createdAt: r.createdAt.toISOString() }));
}

export async function listJobs(storeId: string, appId: string, statuses: PluginJobStatus[], limit = 50): Promise<JobRow[]> {
  await connectDb();
  const rows = await PluginJobModel.find({ storeId, appId, status: { $in: statuses } }).sort({ runAt: statuses.includes("queued") ? 1 : -1 }).limit(limit).lean();
  return rows.map((r) => ({ id: r._id, kind: r.kind, runAt: r.runAt.toISOString(), status: r.status, attempts: r.attempts, note: r.note, payload: r.payload ?? {} }));
}

/** Count and money of each activity type since a date (Overview tabs). */
export async function activityTotals(storeId: string, appId: string, since: Date): Promise<Record<string, { n: number; paise: number }>> {
  await connectDb();
  const rows = await PluginActivityModel.aggregate<{ _id: string; n: number; paise: number }>([
    { $match: { storeId, appId, createdAt: { $gte: since } } },
    { $group: { _id: "$type", n: { $sum: 1 }, paise: { $sum: { $ifNull: ["$amountPaise", 0] } } } },
  ]);
  return Object.fromEntries(rows.map((r) => [r._id, { n: r.n, paise: r.paise }]));
}

/** How many different carts / orders / emails (`ref` or `email`) an activity type touched since a date. */
export async function activityDistinct(storeId: string, appId: string, type: string, since: Date, field: "ref" | "email" = "ref") {
  await connectDb();
  return (await PluginActivityModel.distinct(field, { storeId, appId, type, createdAt: { $gte: since } })).filter(Boolean).length;
}

export async function countJobs(storeId: string, appId: string, status: PluginJobStatus) {
  await connectDb();
  return PluginJobModel.countDocuments({ storeId, appId, status });
}

/** Per-day count of one activity type for the last `days` days (oldest first). */
export async function activityDaily(storeId: string, appId: string, type: string, days = 14, field: "count" | "paise" = "count"): Promise<number[]> {
  await connectDb();
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setTime(start.getTime() - (days - 1) * DAY);
  const rows = await PluginActivityModel.find({ storeId, appId, type, createdAt: { $gte: start } }, { createdAt: 1, amountPaise: 1 }).lean();
  const out = Array.from({ length: days }, () => 0);
  for (const r of rows) {
    const i = Math.floor((r.createdAt.getTime() - start.getTime()) / DAY);
    if (i >= 0 && i < days) out[i]! += field === "paise" ? r.amountPaise ?? 0 : 1;
  }
  return out;
}

/** Abandoned carts page: per cart, how many reminders went out, when the next one is due and whether they were stopped. */
export async function cartReminderStatus(storeId: string, cartIds: string[]) {
  const out = new Map<string, { sent: number; nextAt?: string; stopped: boolean }>();
  if (!cartIds.length) return out;
  await connectDb();
  const [acts, jobs] = await Promise.all([
    PluginActivityModel.find({ storeId, appId: "abandoned-cart", type: { $in: ["reminder_sent", "opted_out"] }, ref: { $in: cartIds } }, { type: 1, ref: 1 }).lean(),
    PluginJobModel.find({ storeId, appId: "abandoned-cart", status: "queued", "payload.cartId": { $in: cartIds } }, { runAt: 1, payload: 1 }).lean(),
  ]);
  for (const id of cartIds) out.set(id, { sent: 0, stopped: false });
  for (const a of acts) {
    const s = out.get(a.ref ?? "");
    if (!s) continue;
    if (a.type === "reminder_sent") s.sent++; else s.stopped = true;
  }
  for (const j of jobs) {
    const s = out.get(String(j.payload.cartId));
    const at = j.runAt.toISOString();
    if (s && (!s.nextAt || at < s.nextAt)) s.nextAt = at;
  }
  return out;
}

/** Queue health for the super admin System page. */
export async function jobQueueHealth() {
  await connectDb();
  const now = new Date();
  const [queued, due, failed24h, done24h] = await Promise.all([
    PluginJobModel.countDocuments({ status: "queued" }),
    PluginJobModel.countDocuments({ status: "queued", runAt: { $lte: new Date(now.getTime() - 5 * 60_000) } }),
    PluginJobModel.countDocuments({ status: "failed", updatedAt: { $gte: new Date(now.getTime() - DAY) } }),
    PluginJobModel.countDocuments({ status: { $in: ["done", "skipped"] }, updatedAt: { $gte: new Date(now.getTime() - DAY) } }),
  ]);
  return { queued, overdue: due, failed24h, done24h };
}
