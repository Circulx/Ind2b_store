import "server-only";
import type { AppDef, PlanId, Store } from "@/lib/types";

/**
 * Rules for installing and removing plugins on a merchant store.
 *
 * Install:
 *   - Plugin must be published in the catalogue.
 *   - Plan gates (e.g. B2B Wholesale needs Grow or Pro).
 *   - Already installed → no-op (safe to call again).
 *
 * Uninstall:
 *   - At least one payment plugin must stay (Razorpay and/or Cash on Delivery).
 *   - Theme sections owned by the plugin are removed from live and draft designs.
 *   - Saved plugin settings and queued background jobs for that plugin are cleared.
 */

export const PAYMENT_APP_IDS = ["razorpay", "cod"] as const;
const PLAN_RANK: Record<PlanId, number> = { starter: 0, grow: 1, pro: 2 };

export type MerchantAppError = "unknown_app" | "plan_required" | "last_payment" | "not_installed";

export function installBlockReason(store: Store, app: AppDef | null | undefined): MerchantAppError | null {
  if (!app || app.status !== "published") return "unknown_app";
  if (store.installedApps.includes(app.id)) return null;
  if (app.id === "b2b-wholesale" && PLAN_RANK[store.plan] < PLAN_RANK.grow) return "plan_required";
  return null;
}

export function uninstallBlockReason(store: Store, appId: string): MerchantAppError | null {
  if (!store.installedApps.includes(appId)) return "not_installed";
  if (!(PAYMENT_APP_IDS as readonly string[]).includes(appId)) return null;
  const payments = PAYMENT_APP_IDS.filter((id) => store.installedApps.includes(id));
  if (payments.length <= 1) return "last_payment";
  return null;
}

/** Payment toggles in store settings that should match installed payment plugins. */
export function paymentSettingsPatch(store: Store, appId: string, installing: boolean): Partial<Store["settings"]["payments"]> | undefined {
  if (appId === "razorpay") return { razorpay: installing };
  if (appId === "cod") return { cod: installing };
  return undefined;
}