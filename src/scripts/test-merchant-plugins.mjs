#!/usr/bin/env node
/**
 * `node src/scripts/test-merchant-plugins.mjs` — sanity check for demo store plugin state (MongoDB only).
 */
import { loadEnv, dbName, requireMongoUri } from "./load-env.mjs";

loadEnv(true);
requireMongoUri("node src/scripts/test-merchant-plugins.mjs");

const { default: mongoose } = await import("mongoose");
await mongoose.connect(process.env.MONGODB_URI, { dbName: dbName(), serverSelectionTimeoutMS: 10_000 });

const stores = mongoose.connection.db.collection("stores");
const store = await stores.findOne({ slug: "priyahandlooms" });
if (!store) {
  console.error("Demo store priyahandlooms not found. Use SEED_DEMO_DATA=true on an empty database.");
  await mongoose.disconnect();
  process.exit(1);
}

const installed = store.installedApps ?? [];
const payments = ["razorpay", "cod"].filter((id) => installed.includes(id));
const payFlags = store.settings?.payments ?? {};
console.log(`Store ${store.slug}: plugins=[${installed.join(", ")}]`);
console.log(`Payment flags: razorpay=${!!payFlags.razorpay} cod=${!!payFlags.cod}`);

let fail = 0;
const ok = (label, cond) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { fail++; console.log(`  ✗ ${label}`); }
};

ok("at least one payment plugin installed", payments.length >= 1);
for (const id of payments) {
  const key = id === "razorpay" ? "razorpay" : "cod";
  ok(`${id} installed → settings.payments.${key} is on`, !!payFlags[key]);
}

await mongoose.disconnect();
console.log(fail ? `\n${fail} check(s) failed.` : "\nChecks passed. Full flow: sign in as merchant → /dashboard/apps → Install / Uninstall.");
process.exit(fail ? 1 : 0);