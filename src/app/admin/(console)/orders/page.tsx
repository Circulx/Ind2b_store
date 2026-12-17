import { redirect } from "next/navigation";
import { Card, PageHeader, StatusPill, Table, Td, Th, formatINR } from "@/components/ui";
import { Empty, FilterBar, Pager, fmtDateTime } from "@/components/superadmin/bits";
import { OpenStore } from "@/components/admin/open-store";
import { ORDER_STATUS, PAYMENT_STATUS, type OrderStatus } from "@/lib/types";
import { ownedStores, ownerOrders } from "@/lib/services/owner";
import { requireAdmin } from "@/lib/portals/admin";

export const metadata = { title: "Orders" };

/** Admin: orders of all their own stores. Super admins have their own orders page. */
export default async function Orders({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; store?: string; page?: string }> }) {
  const [session, sp] = await Promise.all([requireAdmin(), searchParams]);
  if (session.role === "superadmin") redirect("/superadmin/orders");
  const status = sp.status && sp.status in ORDER_STATUS ? (sp.status as OrderStatus) : undefined;
  const [stores, r] = await Promise.all([ownedStores(session.userId), ownerOrders(session.userId, { q: sp.q, status, storeId: sp.store || undefined, page: Number(sp.page) || 1 })]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Orders" subtitle="From all your stores. Open an order to fulfil, deliver or cancel it." />
      <FilterBar q={sp.q} placeholder="Search order number, name, email or phone" clearHref="/admin/orders" selects={[
        { name: "status", label: "Status", value: status, options: Object.entries(ORDER_STATUS).map(([k, v]) => [k, v.label]) },
        { name: "store", label: "Store", value: sp.store, options: stores.map((s) => [s.id, s.name]) },
      ]} />
      <Card>
        <Table>
          <thead><tr><Th>Order</Th><Th>Store</Th><Th>Customer</Th><Th>Placed</Th><Th>Payment</Th><Th>Status</Th><Th right>Total</Th></tr></thead>
          <tbody>
            {r.orders.map((o) => (
              <tr key={o.id} className="hover:bg-subtle">
                <Td><OpenStore storeId={o.storeId} to={`/dashboard/orders/${o.id}`} className="font-mono">#{o.number}</OpenStore></Td>
                <Td>{o.storeName}</Td>
                <Td>{o.customer.name}<div className="text-xs text-muted">{o.customer.city}</div></Td>
                <Td className="whitespace-nowrap text-muted">{fmtDateTime(o.createdAt)}</Td>
                <Td><StatusPill tone={PAYMENT_STATUS[o.payment.status].tone}>{PAYMENT_STATUS[o.payment.status].label}</StatusPill></Td>
                <Td><StatusPill tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</StatusPill></Td>
                <Td right>{formatINR(o.totalPaise)}</Td>
              </tr>
            ))}
            {r.orders.length === 0 && <Empty colSpan={7}>No orders {sp.q || status || sp.store ? "match" : "yet"}.</Empty>}
          </tbody>
        </Table>
      </Card>
      <Pager page={r.page} pages={r.pages} total={r.total} base="/admin/orders" params={{ q: sp.q, status, store: sp.store }} />
    </div>
  );
}
