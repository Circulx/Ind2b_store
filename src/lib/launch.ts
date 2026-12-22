import type { Store } from "./types";

export type LaunchStep = { id: string; label: string; done: boolean; required: boolean; href: string };

/** What a store needs before it opens to shoppers. Required steps block the Launch button; the rest are advice. */
export function launchChecklist(store: Store, activeProducts: number): LaunchStep[] {
  const payments = store.installedApps.some((a) => a === "razorpay" || a === "cod") && Object.values(store.settings.payments).some(Boolean);
  return [
    { id: "product", label: "Add at least one product shoppers can buy", done: activeProducts > 0, required: true, href: "/dashboard/products/new" },
    { id: "design", label: "Customise and publish your store design", done: store.theme.version > 1, required: true, href: "/dashboard/editor" },
    { id: "payments", label: "Turn on a payment method (online payments or cash on delivery)", done: payments, required: true, href: "/dashboard/apps" },
    { id: "email", label: "Add the email address shoppers can contact you on", done: !!store.settings.email, required: true, href: "/dashboard/settings" },
    { id: "contact", label: "Add your phone number and business address", done: !!(store.settings.phone && store.settings.address), required: false, href: "/dashboard/settings" },
    { id: "kyc", label: "Verify your business (KYC) to receive payouts", done: store.kyc === "verified" || store.kyc === "pending", required: false, href: "/dashboard/settings#kyc" },
  ];
}

export const readyToLaunch = (steps: LaunchStep[]) => steps.every((s) => s.done || !s.required);
