import "server-only";
import { MetaModel, StoreModel } from "./models";

/**
 * One-time data updates, each recorded in "meta" so it runs once per database.
 * They must be safe to run twice (two servers can start at the same moment).
 */
const MIGRATIONS: { id: string; run: () => Promise<unknown> }[] = [
  {
    // Before the Launch step, publishing made a store live. Those stores count as launched.
    id: "migrate:launched-at",
    run: () => StoreModel.updateMany(
      { launchedAt: null, $or: [{ status: "active" }, { status: "suspended", "theme.version": { $gt: 1 } }] },
      [{ $set: { launchedAt: "$createdAt" } }],
      { updatePipeline: true },
    ),
  },
];

export async function ensureMigrations() {
  for (const m of MIGRATIONS) {
    if (await MetaModel.exists({ _id: m.id })) continue;
    try {
      await m.run();
    } catch (e) {
      // Not recorded, so it is tried again on the next start. The site keeps working meanwhile.
      console.error(`[ind2b] Data update "${m.id}" failed:`, e);
      continue;
    }
    await MetaModel.updateOne({ _id: m.id }, { $set: { at: new Date() } }, { upsert: true });
    console.info(`[ind2b] Data update "${m.id}" done.`);
  }
}
