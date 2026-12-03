import Link from "next/link";
import { listAllDiscounts, storeOptions } from "@/lib/services/platform";
import { Card, PageHeader, StatusPill, Table, Td, Th, formatINR } from "@/components/ui";
import { ActionButton, Empty, FilterBar, hideBelow } from "@/components/superadmin/bits";
import { Flash } from "@/components/superadmin/flash";
import { requireSuperAdminPortal } from "@/lib/portals/superadmin";
import { encryptValue, fingerprint, revealedStoreIds } from "@/lib/security/privacy";
import { PrivacyNote, Sealed } from "@/components/superadmin/sealed";
import { discountAction } from "@/actions/superadmin-portal";

export const metadata = { title: "Discount codes" };

/** Discount codes across every store (switch off abusive codes, delete old ones). */
export default async function Discounts({ searchParams }: { searchParams: Promise<{ q?: string; store?: string; ok?: string; error?: string }> }) {
  const [session, sp] = await Promise.all([requireSuperAdminPortal(), searchParams]);
  const store = sp.store && /^st_[A-Za-z0-9_-]{1,60}$/.test(sp.store) ? sp.store : undefined;
  const [rows, stores, open] = await Promise.all([listAllDiscounts({ q: sp.q, storeId: store }), storeOptions(), revealedStoreIds(session)]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Discount codes" subtitle={`${rows.length} codes across all stores`} />
      <Flash sp={sp} />
      <PrivacyNote revealed={open.size} />
      <FilterBar q={sp.q} placeholder="Search code" clearHref="/superadmin/discounts" selects={[{ name: "store", label: "Store", value: store, options: stores.map((s) => [s.id, s.name]) }]} />
      <Card>
        <Table>
          <thead><tr><Th>Code</Th><Th className={hideBelow.md}>Store</Th><Th>Value</Th><Th right className={hideBelow.sm}>Uses</Th><Th className={hideBelow.sm}>State</Th><Th right>Actions</Th></tr></thead>
          <tbody>
            {rows.map((d) => {
              const show = open.has(d.storeId);                 // this store's data revealed for this session
              const codeToken = encryptValue(d.code);           // the buttons send the code encrypted (AES-256-GCM)
              return (
              <tr key={`${d.storeId}:${fingerprint(d.code)}`} className="hover:bg-subtle">
                <Td><span className="font-mono font-semibold"><Sealed show={show} value={d.code} /></span><div className="text-xs text-muted md:hidden">{d.storeName}</div>{!d.active && <div className="mt-1 sm:hidden"><StatusPill tone="neutral">Off</StatusPill></div>}</Td>
                <Td className={hideBelow.md}><Link href={`/superadmin/stores/${d.storeId}`} className="text-teal-700">{d.storeName}</Link></Td>
                <Td><Sealed show={show} value={d.value} kind="number">{d.type === "percent" ? `${d.value}% off` : `${formatINR(d.value * 100)} off`}{d.minSubtotalPaise > 0 && <div className="text-xs text-muted">over {formatINR(d.minSubtotalPaise)}</div>}</Sealed></Td>
                <Td right className={hideBelow.sm}>{d.uses}</Td>
                <Td className={hideBelow.sm}><StatusPill tone={d.active ? "ok" : "neutral"}>{d.active ? "Active" : "Off"}</StatusPill></Td>
                <Td right>
                  <div className="flex flex-col items-end gap-1.5 sm:flex-row sm:justify-end sm:gap-4">
                    <ActionButton action={discountAction} fields={{ storeId: d.storeId, codeToken, op: "toggle" }} label={d.active ? "Switch off" : "Switch on"} link="teal" />
                    <ActionButton action={discountAction} fields={{ storeId: d.storeId, codeToken, op: "delete" }} label="Delete" link="bad" confirm={show ? `Delete code ${d.code} from ${d.storeName}?` : `Delete this discount code (enc·${fingerprint(d.code)}) from ${d.storeName}?`} />
                  </div>
                </Td>
              </tr>
              );
            })}
            {rows.length === 0 && <Empty colSpan={6}>No discount codes match.</Empty>}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
