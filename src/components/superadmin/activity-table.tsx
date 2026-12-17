import Link from "next/link";
import { StatusPill, Table, Td, Th, type Tone } from "@/components/ui";
import { Empty, fmtDateTime, hideBelow } from "@/components/superadmin/bits";
import { Sealed } from "@/components/superadmin/sealed";
import { formatINR } from "@/lib/utils/format";
import type { Activity, ActivityType } from "@/lib/services/activity";

const TAG: Record<ActivityType, { label: string; tone: Tone }> = {
  order: { label: "Order", tone: "ok" }, cart: { label: "Cart", tone: "info" }, manage: { label: "Store change", tone: "teal" }, store: { label: "New store", tone: "ok" },
  product: { label: "Product", tone: "neutral" }, account: { label: "Account", tone: "info" }, shopper: { label: "Shopper", tone: "info" }, signin: { label: "Sign-in", tone: "neutral" },
  review: { label: "Review", tone: "warn" }, lead: { label: "Lead", tone: "warn" }, staff: { label: "Super admin", tone: "teal" },
};

/** Activity feed. Merchant data stays encrypted unless that store is revealed for this session. */
export function ActivityTable({ rows, open }: { rows: Activity[]; open: Set<string> }) {
  return (
    <Table>
      <thead><tr><Th>When</Th><Th className={hideBelow.sm}>Type</Th><Th>What happened</Th><Th className={hideBelow.md}>Store</Th><Th className={hideBelow.lg}>By</Th></tr></thead>
      <tbody>
        {rows.map((a) => (
          <tr key={a.id}>
            <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(a.at)}</Td>
            <Td className={hideBelow.sm}><StatusPill tone={TAG[a.type].tone} dot={false}>{TAG[a.type].label}</StatusPill></Td>
            <Td>
              {a.href ? <Link href={a.href} className="font-medium text-teal-700">{a.text}</Link> : <span className="break-words">{a.text}</span>}
              {a.sealed && <div className="flex flex-wrap gap-x-3 text-xs text-muted">{a.sealed.map((v, i) => <Sealed key={i} show={!!a.storeId && open.has(a.storeId)} value={v.value} kind={v.kind}>{v.kind === "money" ? formatINR(Number(v.value ?? 0)) : undefined}</Sealed>)}</div>}
              <div className="text-xs text-muted md:hidden">{a.storeName}</div>
              {a.who && <div className="text-xs text-muted lg:hidden">{a.who}</div>}
            </Td>
            <Td className={hideBelow.md}>{a.storeId ? <Link href={`/superadmin/stores/${a.storeId}`} className="text-teal-700">{a.storeName}</Link> : "—"}</Td>
            <Td className={hideBelow.lg}>{a.who ?? "—"}</Td>
          </tr>
        ))}
        {rows.length === 0 && <Empty colSpan={5}>Nothing here yet.</Empty>}
      </tbody>
    </Table>
  );
}
