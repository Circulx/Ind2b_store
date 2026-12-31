import Link from "next/link";
import { ORDER_STATUS, PAYMENT_STATUS, listOrders, listProducts, storeStats } from "@/lib/services";
import { Banner, Button, ButtonLink, Card, Icon, KpiCard, PageHeader, StatusPill, Table, Td, Th, formatINR, formatINRCompact } from "@/components/ui";
import { BarChart } from "@/components/ui/bar-chart";
import { requireStore, storeHostLabel, storeUrl, storeViewUrl } from "@/lib/portals/merchant";
import { launchChecklist, readyToLaunch } from "@/lib/launch";
import { storeJourneySteps } from "@/lib/store-journey";
import { launchStoreAction } from "@/actions/dashboard";

export const metadata = { title: "Home" };

export default async function Home({ searchParams }: { searchParams: Promise<{ welcome?: string; launched?: string; launch?: string }> }) {
  const { welcome, launched, launch } = await searchParams;
  const { session, store } = await requireStore();
  const [stats, orders, products] = await Promise.all([storeStats(store.id), listOrders(store.id), listProducts(store.id)]);

  const activeCount = products.filter((p) => p.status === "active").length;
  const checklist = launchChecklist(store, activeCount);
  const doneCount = checklist.filter((c) => c.done).length;
  const ready = readyToLaunch(checklist);
  const inSetup = store.status === "setup";
  const journey = storeJourneySteps(store, activeCount, orders.length);
  const journeyDone = journey.filter((j) => j.done).length;
  const labels = stats.dailySalesPaise.map((_, i) => {
    const d = new Date(Date.now() - (13 - i) * 864e5);
    return i % 2 === 1 ? "" : `${d.getDate()}/${d.getMonth() + 1}`;
  });

  return (
    <div className="flex flex-col gap-6">
      {welcome && (
        <Banner tone="ok" icon="check-circle" action={<a href={storeViewUrl(store)} target="_blank" rel="noopener" className="text-sm font-semibold text-teal-700">Preview your store</a>}>
          <strong>{store.name}</strong> is created. Finish the steps below, then launch it to open it to shoppers.
        </Banner>
      )}
      {launched && store.status === "active" && (
        <Banner tone="ok" icon="check-circle" action={<a href={storeUrl(store)} target="_blank" rel="noopener" className="text-sm font-semibold text-teal-700">Open your store</a>}>
          <strong>{store.name}</strong> is live at <span className="font-mono">{storeHostLabel(store)}</span>. Share the link to get your first order.
        </Banner>
      )}
      <PageHeader title={`Namaste, ${session.name.split(" ")[0]}`} subtitle="Here's what's happening in your store." actions={<>
        <ButtonLink href="/dashboard/products/new" icon="plus" variant="secondary">Add product</ButtonLink>
        <ButtonLink href="/dashboard/editor" icon="palette">Customise store</ButtonLink>
      </>} />

      {(inSetup || doneCount < checklist.length) && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{inSetup ? "Launch your store" : "Finish setting up"}</h2>
              <p className="text-sm text-muted">
                {inSetup
                  ? <>Shoppers see an &ldquo;Opening soon&rdquo; page until you launch. {doneCount} of {checklist.length} steps done.</>
                  : `${doneCount} of ${checklist.length} steps done`}
              </p>
            </div>
            {inSetup && <StatusPill tone="warn">Not live yet</StatusPill>}
          </div>
          {launch === "incomplete" && <p role="alert" className="mt-3 rounded-control bg-bad-50 p-2.5 text-sm text-bad">Finish the required steps first.</p>}
          <ol className="mt-4 flex flex-col divide-y divide-line-soft">
            {checklist.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5">
                <Icon name={c.done ? "check-circle" : "clock"} size={18} className={c.done ? "text-ok" : "text-muted"} />
                <span className={c.done ? "flex-1 text-muted line-through" : "flex-1"}>
                  {c.label}{!c.done && !c.required && <span className="ml-2 text-xs text-muted">(recommended)</span>}
                </span>
                {!c.done && <Link href={c.href} className="text-sm font-semibold text-teal-700">Start</Link>}
              </li>
            ))}
          </ol>
          {inSetup && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <form action={launchStoreAction}><Button disabled={!ready} icon="rocket">Launch store</Button></form>
              <a href={storeViewUrl(store)} target="_blank" rel="noopener" className="text-sm font-semibold text-teal-700">Preview first</a>
              {!ready && <span className="text-xs text-muted">Finish the steps without &ldquo;recommended&rdquo; to launch.</span>}
            </div>
          )}
        </Card>
      )}

      {journeyDone < journey.length && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Your website journey</h2>
              <p className="text-sm text-muted">From products and pages to checkout and fulfilment — {journeyDone} of {journey.length} done.</p>
            </div>
            <ButtonLink href="/dashboard/online-store" variant="secondary" size="sm" icon="layers">Pages &amp; theme</ButtonLink>
          </div>
          <ol className="mt-4 flex flex-col divide-y divide-line-soft">
            {journey.map((j) => (
              <li key={j.id} className="flex items-center gap-3 py-2.5 text-sm">
                <Icon name={j.done ? "check-circle" : "clock"} size={18} className={j.done ? "text-ok" : "text-muted"} />
                <span className={j.done ? "flex-1 text-muted line-through" : "flex-1"}>{j.label}</span>
                {!j.done && <Link href={j.href} className="font-semibold text-teal-700">Open</Link>}
              </li>
            ))}
          </ol>
          <p className="mt-3 border-t border-line pt-3 text-xs text-muted">Shoppers browse your home and product pages → cart → checkout → confirmation email. You fulfil orders and add tracking under Orders.</p>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Sales today" value={formatINR(stats.salesTodayPaise, { decimals: false })} icon="rupee" />
        <KpiCard label="Sales, last 14 days" value={formatINRCompact(stats.sales14dPaise)} icon="chart-line" />
        <KpiCard label="Orders to fulfil" value={stats.toFulfil} hint={<Link href="/dashboard/orders?status=unfulfilled" className="font-semibold text-teal-700">Go to orders</Link>} icon="box" />
        <KpiCard label="Average order value" value={formatINR(stats.aovPaise, { decimals: false })} icon="receipt" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <h2 className="font-semibold">Sales, last 14 days</h2>
          <BarChart values={stats.dailySalesPaise.map((p) => Math.round(p / 100))} labels={labels} label="Daily sales in rupees" format={(v) => `₹${v.toLocaleString("en-IN")}`} />
        </Card>
        <Card className="flex flex-col">
          <div className="flex items-center justify-between p-5 pb-3"><h2 className="font-semibold">Recent orders</h2><Link href="/dashboard/orders" className="text-sm font-semibold text-teal-700">View all</Link></div>
          <Table>
            <thead><tr><Th>Order</Th><Th>Customer</Th><Th>Status</Th><Th right>Total</Th></tr></thead>
            <tbody>
              {orders.slice(0, 5).map((o) => (
                <tr key={o.id}>
                  <Td mono><Link href={`/dashboard/orders/${o.id}`} className="font-semibold text-teal-700">#{o.number}</Link></Td>
                  <Td>{o.customer.name}</Td>
                  <Td><StatusPill tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</StatusPill></Td>
                  <Td right>{formatINR(o.totalPaise)}<div className="font-sans text-[11px] text-muted">{PAYMENT_STATUS[o.payment.status].label}</div></Td>
                </tr>
              ))}
              {orders.length === 0 && <tr><Td colSpan={4} className="py-8 text-center text-muted">No orders yet. Share your store link to get your first sale.</Td></tr>}
            </tbody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
