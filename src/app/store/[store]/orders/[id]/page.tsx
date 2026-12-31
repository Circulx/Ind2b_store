import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ORDER_STATUS, getOrder, pluginSettingsOf } from "@/lib/services";
import { on } from "@/lib/plugins/registry";
import { Icon, formatINR } from "@/components/ui";
import { resolveStore } from "@/lib/storefront";
import { orderAccessSecondsLeft } from "@/lib/storefront/order-access";
import { OrderTimeline } from "@/components/storefront/order-timeline";
import { getCustomerSession } from "@/lib/auth/customer";

export const metadata: Metadata = { title: "Order", robots: { index: false } };

export default async function ThankYou({ params, searchParams }: { params: Promise<{ store: string; id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { store: slug, id } = await params;
  const { t } = await searchParams;
  const { store, base } = await resolveStore(slug);
  // Just placed, signed-in owner, or valid signed link from email / Track order.
  const [jar, me] = await Promise.all([cookies(), getCustomerSession(store.id)]);
  const order = await getOrder(store.id, id);
  if (!order) notFound();
  const justPlaced = jar.get(`last_order_${store.id}`)?.value === id;
  const signedIn = !!(me && order.customerId === me.customerId);
  const signedLink = orderAccessSecondsLeft(store.id, id, t) > 0;
  if (!justPlaced && !signedIn && !signedLink) notFound();
  const gst = await pluginSettingsOf(store, "gst-invoice");
  const invoiceOn = !!gst && on(gst, "customerDownload");
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-14">
      <div className="flex items-center gap-3 text-ok"><Icon name="check-circle" size={32} /><h1 className="text-3xl font-semibold text-ink" style={{ fontFamily: "var(--store-font)" }}>{justPlaced ? `Thank you, ${order.customer.name.split(" ")[0]}!` : `Order #${order.number}`}</h1></div>
      {justPlaced
        ? <p>Order <b>#{order.number}</b> is confirmed. We emailed the details to {order.customer.email}. You can return anytime via <a href={`${base}/track`} className="font-semibold underline" style={{ color: "var(--store-primary)" }}>Track order</a>.</p>
        : <p>Placed on {new Date(order.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })} · <b>{ORDER_STATUS[order.status].label}</b></p>}
      <div className="rounded-card border border-line bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Status</h2>
        <OrderTimeline order={order} />
      </div>
      <div className="flex flex-col gap-2 rounded-card border border-line bg-white p-6 text-sm">
        {order.lines.map((l) => <div key={l.variantId} className="flex justify-between"><span>{l.title} · {l.variantTitle} × {l.qty}</span><span className="font-mono">{formatINR(l.unitPricePaise * l.qty)}</span></div>)}
        {(order.addons ?? []).map((a) => <div key={a.appId} className="flex flex-col"><div className="flex justify-between"><span>{a.label}</span><span className="font-mono">{formatINR(a.pricePaise)}</span></div>{a.note && <span className="text-xs text-muted">“{a.note}”</span>}</div>)}
        {order.loyalty && order.loyalty.discountPaise > 0 && <div className="flex justify-between text-ok"><span>Loyalty points ({order.loyalty.redeemedPoints})</span><span className="font-mono">−{formatINR(order.loyalty.discountPaise)}</span></div>}
        <div className="flex justify-between border-t border-line pt-3 font-semibold"><span>Total</span><span className="font-mono">{formatINR(order.totalPaise)}</span></div>
        <div className="text-muted">Payment: {order.payment.method === "cod" ? "Cash on delivery" : "Paid online"} · Delivering to {order.customer.city} {order.customer.pincode}</div>
      </div>
      {order.shipping && (
        <div className="flex flex-col gap-1 rounded-card border border-line bg-white p-5 text-sm">
          <b>Shipped with {order.shipping.courier}</b>
          <span className="text-muted">Tracking number <span className="font-mono text-ink">{order.shipping.trackingId}</span></span>
          {order.shipping.trackingUrl && <a href={order.shipping.trackingUrl} target="_blank" rel="noopener noreferrer" className="font-semibold" style={{ color: "var(--store-primary)" }}>Track your parcel →</a>}
        </div>
      )}
      {order.loyalty && order.loyalty.earnedPoints > 0 && <p className="text-sm text-muted">You earned <b className="text-ink">{order.loyalty.earnedPoints} loyalty points</b> with this order.</p>}
      <div className="flex flex-wrap gap-6">
        {invoiceOn && <a href={`${base}/orders/${order.id}/invoice${t ? `?t=${encodeURIComponent(t)}` : ""}`} target="_blank" rel="noopener" className="font-semibold" style={{ color: "var(--store-primary)" }}>Download GST invoice</a>}
        <a href={`${base}/`} className="font-semibold" style={{ color: "var(--store-primary)" }}>Continue shopping →</a>
        <a href={`${base}/track`} className="font-semibold" style={{ color: "var(--store-primary)" }}>Track another order</a>
        {me ? <a href={`${base}/account`} className="font-semibold" style={{ color: "var(--store-primary)" }}>Your orders</a>
          : <a href={`${base}/account/register`} className="text-sm text-muted underline">Create an account to save your details</a>}
      </div>
    </div>
  );
}
