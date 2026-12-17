import { Card, PageHeader, Table, Td, Th, formatINR } from "@/components/ui";
import { Empty, FilterBar, fmtDate } from "@/components/superadmin/bits";
import { ownedStores, ownerCustomers } from "@/lib/services/owner";

/** /admin/customers for an admin: people who ordered from their stores. */
export async function StoreAdminCustomers({ ownerId, q, storeId }: { ownerId: string; q: string; storeId?: string }) {
  const [stores, rows] = await Promise.all([ownedStores(ownerId), ownerCustomers(ownerId, { q, storeId: storeId || undefined })]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Customers" subtitle="People who ordered from your stores, biggest spenders first." />
      <FilterBar q={q} placeholder="Search name, email or phone" clearHref="/admin/customers" selects={[{ name: "store", label: "Store", value: storeId, options: stores.map((s) => [s.id, s.name]) }]} />
      <Card>
        <Table>
          <thead><tr><Th>Customer</Th><Th>Store</Th><Th>City</Th><Th>Last order</Th><Th right>Orders</Th><Th right>Spent</Th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={`${c.storeId}:${c.email}`}>
                <Td><div className="font-medium">{c.name}</div><div className="text-xs text-muted">{c.email}{c.phone ? ` · ${c.phone}` : ""}</div></Td>
                <Td>{c.storeName}</Td><Td>{c.city}</Td><Td className="whitespace-nowrap text-muted">{fmtDate(c.lastOrderAt)}</Td><Td right>{c.orders}</Td><Td right>{formatINR(c.spentPaise)}</Td>
              </tr>
            ))}
            {rows.length === 0 && <Empty colSpan={6}>No customers {q || storeId ? "match" : "yet"}.</Empty>}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
