import Link from "next/link";
import { ButtonLink, Card, PageHeader, SearchInput, StatusPill, Table, Td, Th, formatINR } from "@/components/ui";
import { Empty, KYC_TONE, STORE_TONE } from "@/components/superadmin/bits";
import { listStoresForOwner } from "@/lib/services";
import { ownerStoreFigures } from "@/lib/services/owner";
import { storeHostLabel } from "@/lib/portals/merchant";
import { OpenStore } from "./open-store";
import { NoStores } from "./no-stores";

/** /admin/stores for an admin: only the stores they own. */
export async function StoreAdminStores({ ownerId, q }: { ownerId: string; q: string }) {
  const all = await listStoresForOwner(ownerId);
  const needle = q.trim().toLowerCase();
  const stores = all.filter((s) => !needle || `${s.name} ${s.slug} ${s.customDomain?.host ?? ""}`.toLowerCase().includes(needle));
  const figures = await ownerStoreFigures(stores.map((s) => s.id));
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="My stores" subtitle={`${all.length} store${all.length === 1 ? "" : "s"}`} actions={all.length > 0 && <ButtonLink href="/start" icon="plus">Create store</ButtonLink>} />
      {all.length === 0 ? <NoStores /> : (
        <>
          <form className="max-w-md"><SearchInput placeholder="Search name or address" defaultValue={q} /></form>
          <Card>
            <Table>
              <thead><tr><Th>Store</Th><Th>Plan</Th><Th>KYC</Th><Th>Status</Th><Th right>To fulfil</Th><Th right>Products</Th><Th right>Sales</Th><Th /></tr></thead>
              <tbody>
                {stores.map((s) => {
                  const f = figures.get(s.id)!;
                  return (
                    <tr key={s.id} className="hover:bg-subtle">
                      <Td><Link href={`/admin/stores/${s.id}`} className="font-medium text-teal-700">{s.name}</Link><div className="font-mono text-xs text-muted">{storeHostLabel(s)}</div></Td>
                      <Td className="capitalize">{s.plan}</Td>
                      <Td><StatusPill tone={KYC_TONE[s.kyc]!}>{s.kyc.replace("_", " ")}</StatusPill></Td>
                      <Td><StatusPill tone={STORE_TONE[s.status]!}>{s.status === "active" ? "live" : s.status === "setup" ? "in setup" : s.status}</StatusPill></Td>
                      <Td right>{f.toFulfil}</Td><Td right>{f.products}</Td><Td right>{formatINR(f.salesPaise)}</Td>
                      <Td right><OpenStore storeId={s.id} variant="secondary" label={`Manage ${s.name}`}>Manage</OpenStore></Td>
                    </tr>
                  );
                })}
                {stores.length === 0 && <Empty colSpan={8}>No store matches.</Empty>}
              </tbody>
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
