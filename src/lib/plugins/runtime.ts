import "server-only";
import { connectDb } from "../db/connect";
import { PluginJobModel } from "../db/models";
import { getStore, getStorePlugins, pluginSettingsOf } from "../services";
import type { Store } from "../types";
import { AUTOMATIONS, type JobResult, type PluginEvent } from "./automations";
import { logActivity, type PluginJob } from "./jobs";

/**
 * Plugin runtime: events and background jobs.
 *
 *   emitPluginEvent(store, event)   tells every installed plugin that something happened (cart contact saved,
 *                                   order placed, order status changed, review submitted). Call it inside
 *                                   `after()` so a slow or failing plugin never delays or breaks the shopper.
 *   runDueJobs()                    runs queued jobs whose time has come. Triggered every minute by the
 *                                   in-process ticker (src/instrumentation.ts) and by GET/POST /api/cron/plugin-jobs.
 */

export async function emitPluginEvent(store: Store, event: PluginEvent) {
  try {
    for (const { app, settings } of await getStorePlugins(store)) {
      const handler = AUTOMATIONS[app.id]?.on?.[event.type] as ((ctx: { store: Store; settings: typeof settings }, e: PluginEvent) => Promise<void>) | undefined;
      if (!handler) continue;
      try {
        await handler({ store, settings }, event);
      } catch (e) {
        console.error(`[plugins] ${app.id} failed on ${event.type}:`, e);
      }
    }
  } catch (e) {
    console.error(`[plugins] could not deliver ${event.type}:`, e);
  }
}

const MAX_ATTEMPTS = 3;
const LOCK_MS = 5 * 60_000;
const g = globalThis as unknown as { __ind2bJobsRunning?: Promise<RunSummary> };
export type RunSummary = { done: number; skipped: number; later: number; retried: number; failed: number };

/** Runs up to `max` due jobs. Overlapping calls in one process share the run; other servers are kept out by the claim. */
export function runDueJobs(max = 50): Promise<RunSummary> {
  return (g.__ind2bJobsRunning ??= runBatch(max).finally(() => { g.__ind2bJobsRunning = undefined; }));
}

async function runBatch(max: number): Promise<RunSummary> {
  await connectDb();
  const out: RunSummary = { done: 0, skipped: 0, later: 0, retried: 0, failed: 0 };
  const stores = new Map<string, Store | undefined>();
  for (let i = 0; i < max; i++) {
    const now = new Date();
    // Claim one due job. A job left "running" by a crashed server is taken again once its lock expires.
    const job = await PluginJobModel.findOneAndUpdate(
      { runAt: { $lte: now }, $or: [{ status: "queued" }, { status: "running", lockedUntil: { $lt: now } }] },
      { $set: { status: "running", lockedUntil: new Date(now.getTime() + LOCK_MS), updatedAt: now }, $inc: { attempts: 1 } },
      { sort: { runAt: 1 }, returnDocument: "after" },
    ).lean<PluginJob | null>();
    if (!job) break;

    let result: JobResult;
    try {
      result = await runOne(job, stores);
    } catch (e) {
      const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      const final = job.attempts >= MAX_ATTEMPTS;
      await PluginJobModel.updateOne({ _id: job._id }, {
        $set: final
          ? { status: "failed", note: msg, lockedUntil: null, updatedAt: new Date() }
          : { status: "queued", note: `Attempt ${job.attempts} failed: ${msg}`, runAt: new Date(Date.now() + job.attempts * 10 * 60_000), lockedUntil: null, updatedAt: new Date() },
      });
      if (final) {
        out.failed++;
        await logActivity({ storeId: job.storeId, appId: job.appId, type: "error", text: `A background task failed after ${MAX_ATTEMPTS} tries: ${msg}`, ref: String(job.payload.cartId ?? job.payload.orderId ?? job._id) }).catch(() => {});
        console.error(`[plugins] job ${job._id} failed:`, e);
      } else out.retried++;
      continue;
    }
    if (result.status === "later") {
      await PluginJobModel.updateOne({ _id: job._id }, { $set: { status: "queued", runAt: result.runAt, note: result.note, lockedUntil: null, updatedAt: new Date() }, $inc: { attempts: -1 } });
      out.later++;
    } else {
      await PluginJobModel.updateOne({ _id: job._id }, { $set: { status: result.status, note: result.note, lockedUntil: null, updatedAt: new Date() } });
      out[result.status]++;
    }
  }
  return out;
}

async function runOne(job: PluginJob, stores: Map<string, Store | undefined>): Promise<JobResult> {
  if (!stores.has(job.storeId)) stores.set(job.storeId, await getStore(job.storeId));
  const store = stores.get(job.storeId);
  if (!store) return { status: "skipped", note: "Store no longer exists" };
  if (store.status === "suspended") return { status: "skipped", note: "Store is suspended" };
  const settings = await pluginSettingsOf(store, job.appId);
  if (!settings) return { status: "skipped", note: "Plugin is no longer installed" };
  const handler = AUTOMATIONS[job.appId]?.jobs?.[job.kind];
  if (!handler) throw new Error(`No handler for ${job.appId}/${job.kind}`);
  return handler({ store, settings }, job);
}
