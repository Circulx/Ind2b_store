import Link from "next/link";
import { Card, KpiCard, PageHeader, StatusPill, Table, Td, Th, buttonClass, formatINR, formatINRCompact, formatNumber } from "@/components/ui";
import { Icon, type IconName } from "@/components/ui/icon";
import { BarChart } from "@/components/ui/bar-chart";
<<<<<<< HEAD
import { CardHead, Empty, STORE_TONE, hideBelow } from "@/components/superadmin/bits";
import { ORDER_STATUS } from "@/lib/types";
import { navCounts, platformOverview } from "@/lib/services/platform";
import { ONLINE_MINUTES, liveNow, platformActivity, storesPulse } from "@/lib/services/activity";
import { ActivityTable } from "@/components/superadmin/activity-table";
import { AutoRefresh } from "@/components/superadmin/auto-refresh";
import { ROLE_LABEL } from "@/components/admin/roles";
=======
import { CardHead, Empty, STORE_TONE, fmtDateTime, hideBelow } from "@/components/superadmin/bits";
import { ORDER_STATUS } from "@/lib/types";
import { navCounts, platformOverview } from "@/lib/services/platform";
import { recentAudit } from "@/lib/security/audit";
>>>>>>> origin/main
import { requireSuperAdminPortal } from "@/lib/portals/superadmin";
import { revealedStoreIds } from "@/lib/security/privacy";
import { Sealed } from "@/components/superadmin/sealed";

export const metadata = { title: { absolute: "Dashboard · IND2B super admin" } };

const QUICK: { href: string; icon: IconName; label: string; sub: string }[] = [
  { href: "/superadmin/stores", icon: "store", label: "Stores", sub: "Suspend, plan, domain, delete" },
  { href: "/superadmin/users", icon: "users", label: "Users & staff", sub: "Create, roles, disable" },
  { href: "/superadmin/orders", icon: "receipt", label: "Orders", sub: "Override status, payments" },
  { href: "/superadmin/products", icon: "box", label: "Products", sub: "Unpublish or remove" },
  { href: "/superadmin/kyc", icon: "shield", label: "KYC", sub: "Approve, reject, reset" },
  { href: "/superadmin/sessions", icon: "monitor", label: "Sessions", sub: "Sign anyone out" },
];

<<<<<<< HEAD
const count = (n: number, one: string) => `${formatNumber(n)} ${one}${n === 1 ? "" : "s"}`;

export default async function SuperAdminHome() {
  const session = await requireSuperAdminPortal();
  const [o, counts, live, pulse, feed, open] = await Promise.all([platformOverview(), navCounts(), liveNow(), storesPulse(), platformActivity({ limit: 15 }), revealedStoreIds(session)]);
=======
export default async function SuperAdminHome() {
  const session = await requireSuperAdminPortal();
  const [o, counts, log, open] = await Promise.all([platformOverview(), navCounts(), recentAudit(8), revealedStoreIds(session)]);
>>>>>>> origin/main
  const hour = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const attention = [
    counts.kyc && { href: "/superadmin/kyc", icon: "shield" as const, text: `${counts.kyc} KYC submission${counts.kyc === 1 ? "" : "s"} waiting` },
    counts.plugins && { href: "/superadmin/plugins", icon: "layers" as const, text: `${counts.plugins} plugin${counts.plugins === 1 ? "" : "s"} in review` },
    counts.unfulfilled && { href: "/superadmin/orders?status=unfulfilled", icon: "truck" as const, text: `${counts.unfulfilled} unfulfilled order${counts.unfulfilled === 1 ? "" : "s"}` },
    o.stores.suspended && { href: "/superadmin/stores?status=suspended", icon: "alert" as const, text: `${o.stores.suspended} suspended store${o.stores.suspended === 1 ? "" : "s"}` },
<<<<<<< HEAD
    live.domains.length && { href: `/superadmin/stores/${live.domains[0]}`, icon: "globe" as const, text: `${live.domains.length} custom domain${live.domains.length === 1 ? "" : "s"} to verify` },
    live.reviews && { href: "/superadmin/activity?type=review", icon: "star" as const, text: `${live.reviews} review${live.reviews === 1 ? "" : "s"} waiting for store owners` },
    live.quotes && { href: "/superadmin/activity?type=lead", icon: "inbox" as const, text: `${live.quotes} new quote request${live.quotes === 1 ? "" : "s"}` },
    live.soldOut && { href: "/superadmin/products?status=active", icon: "box" as const, text: `${live.soldOut} live product${live.soldOut === 1 ? "" : "s"} out of stock` },
=======
>>>>>>> origin/main
  ].filter(Boolean) as { href: string; icon: IconName; text: string }[];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Super admin control centre" title={`${greet}, ${session.name.split(" ")[0]}`}
        subtitle="Everything on IND2B in one place: stores, money, people and security."
        actions={<>
<<<<<<< HEAD
          <AutoRefresh />
          <Link href="/superadmin/stores/new" className={buttonClass("secondary", "md")}><Icon name="store" size={17} />Create store</Link>
=======
>>>>>>> origin/main
          <Link href="/superadmin/users#create" className={buttonClass("primary", "md")}><Icon name="plus" size={17} />New account</Link>
          <Link href="/admin" className={buttonClass("secondary", "md")}>Classic admin</Link>
        </>} />

      {attention.length > 0 && (
        <div className="grid-cols-1 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {attention.map((a) => (
            <Link key={a.href} href={a.href} className="flex items-center gap-3 rounded-card border border-[#e9c9a6] bg-saffron-50 px-4 py-3 text-sm font-medium text-ink hover:brightness-[0.98]">
              <Icon name={a.icon} size={18} className="shrink-0 text-saffron-700" /><span className="flex-1">{a.text}</span><Icon name="chevron-right" size={16} className="text-muted" />
            </Link>
          ))}
        </div>
      )}

<<<<<<< HEAD
      <div>
        <h2 className="mb-3 font-semibold">Right now</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <KpiCard label={`Online · last ${ONLINE_MINUTES} min`} value={live.online.admins + live.online.merchants + live.online.superadmins + live.online.shoppers}
            hint={`${count(live.online.admins + live.online.merchants, "store owner")} · ${count(live.online.shoppers, "signed-in shopper")}`} icon="monitor" />
          <KpiCard label="Orders today" value={formatNumber(live.orders)} hint={`${formatINRCompact(live.salesPaise)} sales`} icon="receipt" />
          <KpiCard label="Active carts" value={formatNumber(live.carts)} hint={<Link href="/superadmin/activity?type=cart" className="font-semibold text-teal-700">See carts</Link>} icon="cart" />
          <KpiCard label="New today" value={live.newStores + live.accounts + live.newShoppers + live.products}
            hint={[count(live.newStores, "store"), count(live.accounts, "account"), count(live.newShoppers, "shopper"), count(live.products, "product")].join(" · ")} icon="plus" />
        </div>
      </div>

      <Card>
        <CardHead title="What is happening" action={<Link href="/superadmin/activity" className="text-sm font-semibold text-teal-700">All activity</Link>} />
        <ActivityTable rows={feed} open={open} />
      </Card>

      <h2 className="-mb-3 font-semibold">Platform totals</h2>
=======
>>>>>>> origin/main
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard label="GMV · last 14 days" value={formatINRCompact(o.gmv14dPaise)} hint={`${formatNumber(o.orders14d)} orders`} icon="rupee" />
        <KpiCard label="Subscription MRR" value={formatINRCompact(o.mrrPaise)} hint="Paid plans, live stores" icon="wallet" />
        <KpiCard label="Stores" value={formatNumber(o.stores.total)} hint={`${o.stores.active} live · ${o.stores.setup} in setup`} icon="store" />
<<<<<<< HEAD
        <KpiCard label="Store owners" value={formatNumber(o.users.merchants + o.users.admins)} hint={`${count(o.users.admins, "admin")} · ${count(o.users.merchants, "merchant")}`} icon="building" />
        <KpiCard label="Shopper accounts" value={formatNumber(o.users.shoppers)} hint="Across all stores" icon="user" />
        <KpiCard label="KYC verified stores" value={o.stores.kycVerified} hint={`${o.users.superadmins} super admin${o.users.superadmins === 1 ? "" : "s"} on the platform`} icon="shield" />
=======
        <KpiCard label="Merchants" value={formatNumber(o.users.merchants)} hint={`${o.stores.kycVerified} KYC verified stores`} icon="building" />
        <KpiCard label="Shopper accounts" value={formatNumber(o.users.shoppers)} hint="Across all stores" icon="user" />
        <KpiCard label="Staff" value={o.users.admins + o.users.superadmins} hint={`${o.users.superadmins} super admin${o.users.superadmins === 1 ? "" : "s"}`} icon="users" />
>>>>>>> origin/main
        <KpiCard label="Signed-in devices" value={formatNumber(o.users.devices)} hint={<Link href="/superadmin/sessions" className="font-semibold text-teal-700">Manage sessions</Link>} icon="monitor" />
        <KpiCard label="Disabled accounts" value={o.users.disabled} hint={<Link href="/superadmin/users?tab=disabled" className="font-semibold text-teal-700">Review</Link>} icon="lock" />
      </div>

      <div className="grid-cols-1 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">GMV per day</h2><span className="text-xs text-muted">Excludes cancelled and returned orders</span></div>
          <BarChart values={o.days.map((d) => d.gmvPaise)} labels={o.days.map((d, i) => (i % 2 === 1 || i === o.days.length - 1 ? d.label : ""))} label="GMV per day, last 14 days" format={(v) => formatINRCompact(v)} />
        </Card>
        <Card className="p-4 sm:p-5">
          <h2 className="font-semibold">Stores by plan</h2>
          <BarChart values={o.stores.byPlan.map((p) => p.stores)} labels={o.stores.byPlan.map((p) => p.name)} label="Stores by plan" />
          <div className="mt-2 flex flex-wrap gap-2">
            {(["active", "setup", "suspended"] as const).map((k) => <StatusPill key={k} tone={STORE_TONE[k]!}>{o.stores[k]} {k}</StatusPill>)}
          </div>
        </Card>
      </div>

      <div>
        <h2 className="mb-3 font-semibold">Quick control</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {QUICK.map((q) => (
            <Link key={q.href} href={q.href} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4 transition-colors hover:border-teal-700 hover:bg-teal-100">
              <Icon name={q.icon} size={20} className="text-teal-700" />
              <span className="text-sm font-semibold">{q.label}</span>
              <span className="text-xs text-muted">{q.sub}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="grid-cols-1 grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHead title="Latest orders" action={<Link href="/superadmin/orders" className="text-sm font-semibold text-teal-700">All orders</Link>} />
          <Table>
            <thead><tr><Th>Order</Th><Th className={hideBelow.sm}>Store</Th><Th>Status</Th><Th right>Total</Th></tr></thead>
            <tbody>
              {o.recentOrders.map((r) => (
                <tr key={r.id} className="hover:bg-subtle">
                  <Td><Link href={`/superadmin/orders/${r.id}`} className="font-medium text-teal-700">#{r.number}</Link><div className="text-xs text-muted"><Sealed show={open.has(r.storeId)} value={r.customer} /></div><div className="text-xs text-muted sm:hidden">{r.storeName}</div></Td>
                  <Td className={hideBelow.sm}>{r.storeName}</Td>
                  <Td><StatusPill tone={ORDER_STATUS[r.status].tone}>{ORDER_STATUS[r.status].label}</StatusPill></Td>
                  <Td right><Sealed show={open.has(r.storeId)} value={r.totalPaise} kind="money">{formatINR(r.totalPaise)}</Sealed></Td>
                </tr>
              ))}
              {o.recentOrders.length === 0 && <Empty colSpan={4}>No orders yet.</Empty>}
            </tbody>
          </Table>
        </Card>
        <Card>
<<<<<<< HEAD
          <CardHead title="Stores and who runs them" action={<Link href="/superadmin/stores" className="text-sm font-semibold text-teal-700">All stores</Link>} />
          <Table>
            <thead><tr><Th>Store</Th><Th>Run by</Th><Th right className={hideBelow.sm}>Orders, 7 days</Th><Th right>To fulfil</Th><Th right className={hideBelow.md}>Products</Th></tr></thead>
            <tbody>
              {pulse.map((p) => (
                <tr key={p.id} className="hover:bg-subtle">
                  <Td><Link href={`/superadmin/stores/${p.id}`} className="font-medium text-teal-700">{p.name}</Link><div className="mt-1"><StatusPill tone={STORE_TONE[p.status]!}>{p.status}</StatusPill></div></Td>
                  <Td>{p.owner ? <><Link href={`/superadmin/users/${p.ownerId}`} className="text-teal-700">{p.owner.name}</Link><div className="text-xs text-muted">{ROLE_LABEL[p.owner.role].label}</div></> : "—"}</Td>
                  <Td right className={hideBelow.sm}>{p.week}</Td><Td right>{p.open}</Td><Td right className={hideBelow.md}>{p.products}</Td>
                </tr>
              ))}
              {pulse.length === 0 && <Empty colSpan={5}>No stores yet.</Empty>}
=======
          <CardHead title="Recent activity" action={<Link href="/superadmin/audit" className="text-sm font-semibold text-teal-700">Audit log</Link>} />
          <Table>
            <thead><tr><Th>When</Th><Th>Who</Th><Th>Action</Th></tr></thead>
            <tbody>
              {log.map((l) => (
                <tr key={l.id}>
                  <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(l.at)}</Td>
                  <Td className="text-sm">{l.actorName}</Td>
                  <Td><span className="font-mono text-xs">{l.action}</span><div className="max-w-[220px] truncate font-mono text-[11px] text-muted">{l.target}</div></Td>
                </tr>
              ))}
              {log.length === 0 && <Empty colSpan={3}>No recorded actions yet.</Empty>}
>>>>>>> origin/main
            </tbody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
