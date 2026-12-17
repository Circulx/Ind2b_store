import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getOrder, listProducts, pluginSettingsOf } from "@/lib/services";
import { requireStore } from "@/lib/portals/merchant";
import { buildInvoice, invoiceHtml } from "@/lib/plugins/invoice";

/** Merchant's printable GST invoice for one of their orders (GST Invoices plugin). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await requireStore();
  const settings = await pluginSettingsOf(store, "gst-invoice");
  const order = settings ? await getOrder(store.id, id) : undefined;
  if (!settings || !order) return new NextResponse("Not found", { status: 404 });
  const html = invoiceHtml(buildInvoice(store, order, settings, await listProducts(store.id)), (await headers()).get("x-nonce") ?? "");
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}
