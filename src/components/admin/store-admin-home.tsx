import Link from "next/link";
import { Banner, ButtonLink, Card, KpiCard, PageHeader, StatusPill, Table, Td, Th, formatINR, formatINRCompact } from "@/components/ui";
import { Icon, type IconName } from "@/components/ui/icon";
import { BarChart } from "@/components/ui/bar-chart";
import { CardHead, Empty, STORE_TONE, fmtDateTime } from "@/components/superadmin/bits";
import { ORDER_STATUS, listStoresForOwner, type Store } from "@/lib/services";
import { LOW_STOCK, ownerOrders, ownerProducts, ownerSales, ownerStoreFigures } from "@/lib/services/owner";
import { OpenStore } from "./open-store";
import { NoStores } from "./no-stores";

type Todo = { store: Store; icon: IconName; text: string; to: string; action: string };

/** What each store still needs from the admin. */
function todos(stores: Store[]): Todo[] {
  return stores.flatMap((s) => {
    const t: Todo[] = [];
    if (s.status === "suspended") t.push({ store: s, icon: "alert", text: "is suspended by IND2B. Shoppers cannot buy until a super admin restores it.", to: "/dashboard/settings", action: "Open" });
    if (s.status === "setup") t.push({ store: s, icon: "palette", text: "is not live yet. Finish the launch steps and launch it.", to: "/dashboard", action: "Launch" });
    if (s.kyc === "rejected") t.push({ store: s, icon: "shield", text: `KYC was rejected${s.kycNote ? `: ${s.kycNote}` : "."}`, to: "/dashboard/settings#kyc", action: "Fix KYC" });
    if (s.kyc === "not_started") t.push({ store: s, icon: "shield", text: "needs KYC documents before payouts can start.", to: "/dashboard/settings#kyc", action: "Add KYC" });
    return t;
  });
}

/** /admin for an admin: every store they own at a glance, and nothing else. */
export async function StoreAdminHome({ session, denied }: { session: { userId: string; name: string }; denied: boolean }) {
  const stores = await listStoresForOwner(session.userId);
  const ids = stores.map((s) => s.id);
  const [figures, sales, recent, low] = await Promise.all([
    ownerStoreFigures(ids), ownerSales(ids), ownerOrders(session.userId, { limit: 8 }), ownerProducts(session.userId, { filter: "low", limit: 6 }),
  ]);
  const toFulfil = [...figures.values()].reduce((a, f) => a + f.toFulfil, 0);
  const work = todos(stores);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={`Namaste, ${session.name.split(" ")[0]}`} subtitle="All your stores in one place."
        actions={stores.length > 0 && <ButtonLink href="/start" icon="plus">Create store</ButtonLink>} />
      {denied && <Banner icon="lock">That page is for super admins only.</Banner>}
      {stores.length === 0 ? <NoStores /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Sales today" value={formatINR(sales.todayPaise)} hint={`${formatINRCompact(sales.totalPaise)} in the last 14 days`} icon="rupee" />
            <KpiCard label="Orders to fulfil" value={toFulfil} hint={<Link href="/admin/orders?status=unfulfilled" className="font-semibold text-teal-700">Go to orders</Link>} icon="truck" />
            <KpiCard label="My stores" value={stores.length} hint={`${stores.filter((s) => s.status === "active").length} live`} icon="store" />
            <KpiCard label="Low stock" value={low.total} hint={<Link href="/admin/products?show=low" className="font-semibold text-teal-700">{LOW_STOCK} or fewer left</Link>} icon="box" />
          </div>

          {work.length > 0 && (
            <Card>
              <CardHead title="Needs your attention" />
              <ul className="divide-y divide-line-soft border-t border-line">
                {work.map((w) => (
                  <li key={`${w.store.id}${w.action}`} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <Icon name={w.icon} size={18} className="shrink-0 text-saffron-700" />
                    <span className="flex-1"><b>{w.store.name}</b> {w.text}</span>
                    <OpenStore storeId={w.store.id} to={w.to} label={`${w.action}: ${w.store.name}`}>{w.action}</OpenStore>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardHead title="My stores" action={<Link href="/admin/stores" className="text-sm font-semibold text-teal-700">See all</Link>} />
            <Table>
              <thead><tr><Th>Store</Th><Th>Status</Th><Th right>To fulfil</Th><Th right>Orders</Th><Th right>Products</Th><Th right>Sales</Th><Th /></tr></thead>
              <tbody>
                {stores.slice(0, 8).map((s) => {
                  const f = figures.get(s.id)!;
                  return (
                    <tr key={s.id} className="hover:bg-subtle">
                      <Td><Link href={`/admin/stores/${s.id}`} className="font-medium text-teal-700">{s.name}</Link></Td>
                      <Td><StatusPill tone={STORE_TONE[s.status]!}>{s.status === "active" ? "live" : s.status === "setup" ? "in setup" : s.status}</StatusPill></Td>
                      <Td right>{f.toFulfil}</Td><Td right>{f.orders}</Td><Td right>{f.products}</Td><Td right>{formatINR(f.salesPaise)}</Td>
                      <Td right><OpenStore storeId={s.id} variant="secondary" label={`Manage ${s.name}`}>Manage</OpenStore></Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </Card>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-5">
              <h2 className="font-semibold">Sales, last 14 days</h2>
              <BarChart values={sales.days.map((d) => d.paise)} labels={sales.days.map((d, i) => (i % 2 ? d.label : ""))} label="Sales per day, all my stores" format={(v) => formatINRCompact(v)} />
            </Card>
            <Card>
              <CardHead title="Low stock" action={<Link href="/admin/products?show=low" className="text-sm font-semibold text-teal-700">See all</Link>} />
              <Table>
                <thead><tr><Th>Product</Th><Th>Store</Th><Th right>Left</Th></tr></thead>
                <tbody>
                  {low.products.map((p) => (
                    <tr key={p.id}><Td><OpenStore storeId={p.storeId} to={`/dashboard/products/${p.id}`}>{p.title}</OpenStore></Td><Td className="text-muted">{p.storeName}</Td><Td right className={p.stock <= 0 ? "text-bad" : "text-warn"}>{p.stock}</Td></tr>
                  ))}
                  {low.products.length === 0 && <Empty colSpan={3}>Every live product has enough stock.</Empty>}
                </tbody>
              </Table>
            </Card>
          </div>

          <Card>
            <CardHead title="Latest orders" action={<Link href="/admin/orders" className="text-sm font-semibold text-teal-700">All orders</Link>} />
            <Table>
              <thead><tr><Th>Order</Th><Th>Store</Th><Th>Customer</Th><Th>Placed</Th><Th>Status</Th><Th right>Total</Th></tr></thead>
              <tbody>
                {recent.orders.map((o) => (
                  <tr key={o.id} className="hover:bg-subtle">
                    <Td><OpenStore storeId={o.storeId} to={`/dashboard/orders/${o.id}`} className="font-mono">#{o.number}</OpenStore></Td>
                    <Td>{o.storeName}</Td><Td>{o.customer.name}</Td><Td className="whitespace-nowrap text-muted">{fmtDateTime(o.createdAt)}</Td>
                    <Td><StatusPill tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</StatusPill></Td><Td right>{formatINR(o.totalPaise)}</Td>
                  </tr>
                ))}
                {recent.orders.length === 0 && <Empty colSpan={6}>No orders yet. Share your store links to get the first sale.</Empty>}
              </tbody>
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
