import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { getOrder, listProducts, pluginSettingsOf } from "@/lib/services";
import { resolveStore } from "@/lib/storefront";
import { orderAccessSecondsLeft } from "@/lib/storefront/order-access";
import { getCustomerSession } from "@/lib/auth/customer";
import { buildInvoice, invoiceHtml } from "@/lib/plugins/invoice";
import { on } from "@/lib/plugins/registry";

/** Shopper's own GST invoice: same access rule as the order page (just placed it, or signed in as its owner). */
export async function GET(req: Request, { params }: { params: Promise<{ store: string; id: string }> }) {
  const { store: slug, id } = await params;
  const { store } = await resolveStore(slug);
  const t = new URL(req.url).searchParams.get("t");
  const settings = await pluginSettingsOf(store, "gst-invoice");
  const [jar, me, order] = await Promise.all([cookies(), getCustomerSession(store.id), getOrder(store.id, id)]);
  const allowed = !!order && (jar.get(`last_order_${store.id}`)?.value === id || (!!me && order.customerId === me.customerId) || orderAccessSecondsLeft(store.id, id, t) > 0);
  if (!settings || !on(settings, "customerDownload") || !order || !allowed) return new NextResponse("Not found", { status: 404 });
  const html = invoiceHtml(buildInvoice(store, order, settings, await listProducts(store.id)), (await headers()).get("x-nonce") ?? "");
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}
