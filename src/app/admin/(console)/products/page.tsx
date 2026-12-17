import { redirect } from "next/navigation";
import { Card, Img, PageHeader, StatusPill, Table, Td, Th, formatINR } from "@/components/ui";
import { Empty, FilterBar, Pager } from "@/components/superadmin/bits";
import { OpenStore } from "@/components/admin/open-store";
import { LOW_STOCK, ownedStores, ownerProducts, type ProductFilter } from "@/lib/services/owner";
import { requireAdmin } from "@/lib/portals/admin";

export const metadata = { title: "Products" };
const SHOW: Record<ProductFilter, string> = { active: "Active", draft: "Draft", low: `Low stock (${LOW_STOCK} or fewer)` };

/** Admin: products of all their own stores. Super admins have their own products page. */
export default async function Products({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; store?: string; page?: string }> }) {
  const [session, sp] = await Promise.all([requireAdmin(), searchParams]);
  if (session.role === "superadmin") redirect("/superadmin/products");
  const filter = sp.show && sp.show in SHOW ? (sp.show as ProductFilter) : undefined;
  const [stores, r] = await Promise.all([ownedStores(session.userId), ownerProducts(session.userId, { q: sp.q, filter, storeId: sp.store || undefined, page: Number(sp.page) || 1 })]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Products" subtitle="From all your stores. Open a product to change its price, stock or photos." />
      <FilterBar q={sp.q} placeholder="Search title or SKU" clearHref="/admin/products" selects={[
        { name: "show", label: "Show", value: filter, options: Object.entries(SHOW) },
        { name: "store", label: "Store", value: sp.store, options: stores.map((s) => [s.id, s.name]) },
      ]} />
      <Card>
        <Table>
          <thead><tr><Th>Product</Th><Th>Store</Th><Th>Status</Th><Th right>Stock</Th><Th right>Price</Th></tr></thead>
          <tbody>
            {r.products.map((p) => {
              const prices = p.variants.map((v) => v.pricePaise);
              const min = prices.length ? Math.min(...prices) : 0;
              return (
                <tr key={p.id} className="hover:bg-subtle">
                  <Td><div className="flex items-center gap-3"><Img src={p.images[0]?.url} alt="" className="size-10 shrink-0" /><OpenStore storeId={p.storeId} to={`/dashboard/products/${p.id}`}>{p.title}</OpenStore></div></Td>
                  <Td>{p.storeName}</Td>
                  <Td><StatusPill tone={p.status === "active" ? "ok" : "neutral"}>{p.status === "active" ? "Active" : "Draft"}</StatusPill></Td>
                  <Td right className={p.stock <= 0 ? "text-bad" : p.stock <= LOW_STOCK ? "text-warn" : undefined}>{p.stock}</Td>
                  <Td right>{formatINR(min)}{prices.some((x) => x !== min) && "+"}</Td>
                </tr>
              );
            })}
            {r.products.length === 0 && <Empty colSpan={5}>No products {sp.q || filter || sp.store ? "match" : "yet"}.</Empty>}
          </tbody>
        </Table>
      </Card>
      <Pager page={r.page} pages={r.pages} total={r.total} base="/admin/products" params={{ q: sp.q, show: filter, store: sp.store }} />
    </div>
  );
}
