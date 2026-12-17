import { Card, PageHeader } from "@/components/ui";
import { ActivityTable } from "@/components/superadmin/activity-table";
import { AutoRefresh } from "@/components/superadmin/auto-refresh";
import { PrivacyNote } from "@/components/superadmin/sealed";
import { ActivityFilter } from "@/components/superadmin/activity-filter";
import { ACTIVITY_TYPES, platformActivity, type ActivityType } from "@/lib/services/activity";
import { storeOptions } from "@/lib/services/platform";
import { requireSuperAdminPortal } from "@/lib/portals/superadmin";
import { revealedStoreIds } from "@/lib/security/privacy";

export const metadata = { title: "Live activity" };

/** Everything that happens on the platform in one list: shoppers, store owners, stores and staff. */
export default async function LiveActivity({ searchParams }: { searchParams: Promise<{ type?: string; store?: string }> }) {
  const [session, sp] = await Promise.all([requireSuperAdminPortal(), searchParams]);
  const type = sp.type && sp.type in ACTIVITY_TYPES ? (sp.type as ActivityType) : undefined;
  const store = sp.store && /^st_[A-Za-z0-9_-]{1,60}$/.test(sp.store) ? sp.store : undefined;
  const [rows, stores, open] = await Promise.all([platformActivity({ type, storeId: store, limit: 200 }), storeOptions(), revealedStoreIds(session)]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Live activity" subtitle="Orders, carts, sign-ins, new accounts, and every change store owners and staff make. Latest 200." actions={<AutoRefresh />} />
      <PrivacyNote revealed={open.size} />
      <ActivityFilter type={type} store={store} types={Object.entries(ACTIVITY_TYPES)} stores={stores.map((s) => [s.id, s.name])} />
      <Card><ActivityTable rows={rows} open={open} /></Card>
    </div>
  );
}
