import Link from "next/link";
import { Banner, Card, KpiCard, PageHeader, StatusPill, buttonClass, formatINR } from "@/components/ui";
import { Icon, type IconName } from "@/components/ui/icon";
import { DetailList, KYC_TONE, STORE_TONE, fmtDate } from "@/components/superadmin/bits";
import type { Store } from "@/lib/services";
import { ownerStoreFigures } from "@/lib/services/owner";
import { storeHostLabel, storeViewUrl } from "@/lib/portals/merchant";
import { openStoreAction } from "@/actions/store-switch";
import { OpenStore } from "./open-store";

const AREAS: { to: string; icon: IconName; label: string; sub: string }[] = [
  { to: "/dashboard/orders", icon: "receipt", label: "Orders", sub: "Fulfil, deliver, cancel, invoices" },
  { to: "/dashboard/products", icon: "box", label: "Products", sub: "Prices, stock, photos" },
  { to: "/dashboard/customers", icon: "users", label: "Customers", sub: "Who buys and how much" },
  { to: "/dashboard/discounts", icon: "tag", label: "Discounts", sub: "Codes for this store" },
  { to: "/dashboard/online-store", icon: "palette", label: "Design & domain", sub: "Template, pages, address" },
  { to: "/dashboard/apps", icon: "layers", label: "Plugins", sub: "Install and configure" },
  { to: "/dashboard/analytics", icon: "chart", label: "Analytics", sub: "Sales and best sellers" },
  { to: "/dashboard/settings", icon: "settings", label: "Settings", sub: "Contact, shipping, KYC, plan" },
];

/** /admin/stores/[id] for an admin. The page has already checked that they own this store. */
export async function StoreAdminStore({ store }: { store: Store }) {
  const f = (await ownerStoreFigures([store.id])).get(store.id)!;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow={<Link href="/admin/stores" className="text-teal-700">← My stores</Link>}
        title={<span className="flex items-center gap-3">{store.name}<StatusPill tone={STORE_TONE[store.status]!}>{store.status === "active" ? "live" : store.status === "setup" ? "in setup" : store.status}</StatusPill></span>}
        subtitle={<span className="font-mono text-sm">{storeHostLabel(store)}</span>}
        actions={<>
          <a href={storeViewUrl(store)} target="_blank" rel="noopener" className={buttonClass("secondary", "sm")}><Icon name="eye" size={15} />View store</a>
          <OpenStore storeId={store.id} variant="primary">Manage store</OpenStore>
        </>} />
      {store.status === "suspended" && <Banner icon="alert">This store is suspended by IND2B, so shoppers cannot buy. Contact a super admin to restore it.</Banner>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Sales" value={formatINR(f.salesPaise)} icon="rupee" />
        <KpiCard label="Orders" value={f.orders} icon="receipt" />
        <KpiCard label="To fulfil" value={f.toFulfil} icon="truck" />
        <KpiCard label="Products" value={f.products} icon="box" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {AREAS.map((a) => (
          <form key={a.to} action={openStoreAction}>
            <input type="hidden" name="storeId" value={store.id} /><input type="hidden" name="to" value={a.to} />
            <button className="flex w-full items-start gap-3 rounded-card border border-line bg-surface p-4 text-left hover:border-teal-700 hover:bg-teal-100">
              <Icon name={a.icon} size={20} className="mt-0.5 shrink-0 text-teal-700" />
              <span><span className="block text-sm font-semibold">{a.label}</span><span className="block text-xs text-muted">{a.sub}</span></span>
            </button>
          </form>
        ))}
      </div>
      <Card className="p-5">
        <DetailList rows={[
          ["Category", <span key="c" className="capitalize">{store.category}</span>],
          ["Plan", <span key="p" className="capitalize">{store.plan}</span>],
          ["KYC", <StatusPill key="k" tone={KYC_TONE[store.kyc]!}>{store.kyc.replace("_", " ")}</StatusPill>],
          ["Custom domain", store.customDomain ? `${store.customDomain.host} (${store.customDomain.status})` : "—"],
          ["Plugins", `${store.installedApps.length} installed`],
          ["Created", fmtDate(store.createdAt)],
        ]} />
      </Card>
    </div>
  );
}
