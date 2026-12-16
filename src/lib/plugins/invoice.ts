import type { Order, PluginSettings, Product, Store } from "../types";
import { str } from "./registry";

/** GST invoice calculation and HTML for the GST Invoices plugin. Money is in paise. */
export type InvoiceLine = {
  title: string; variant: string; hsn: string; qty: number; rate: number; taxable: number; cgst: number; sgst: number; igst: number; total: number;
};
export type Invoice = {
  number: string; date: string; seller: { name: string; gstin: string; address: string; state: string; email: string; phone: string };
  buyer: Order["customer"]; interState: boolean; placeOfSupply: string; lines: InvoiceLine[];
  shipping: number; addons: { label: string; paise: number }[]; discount: number; roundOff: number;
  taxable: number; cgst: number; sgst: number; igst: number; total: number; paymentLabel: string; footer: string;
};

export function buildInvoice(store: Store, order: Order, settings: PluginSettings, products: Product[]): Invoice {
  const byId = new Map(products.map((p) => [p.id, p]));
  const interState = order.customer.state !== store.settings.state;
  const ratio = order.subtotalPaise > 0 ? (order.subtotalPaise - order.discountPaise) / order.subtotalPaise : 1;
  const lines: InvoiceLine[] = order.lines.map((l) => {
    const p = byId.get(l.productId);
    const rate = p?.gstRate ?? 5;
    const value = l.unitPricePaise * l.qty * ratio;
    const taxable = store.settings.pricesIncludeGst ? value / (1 + rate / 100) : value;
    const tax = taxable * (rate / 100);
    return {
      title: l.title, variant: l.variantTitle, hsn: p?.hsn ?? "", qty: l.qty, rate,
      taxable: Math.round(taxable), cgst: interState ? 0 : Math.round(tax / 2), sgst: interState ? 0 : Math.round(tax / 2), igst: interState ? Math.round(tax) : 0,
      total: Math.round(taxable + tax),
    };
  });
  const sum = (k: "taxable" | "cgst" | "sgst" | "igst") => lines.reduce((a, l) => a + l[k], 0);
  const addons = (order.addons ?? []).map((a) => ({ label: a.label, paise: a.pricePaise }));
  const computed = lines.reduce((a, l) => a + l.total, 0) + order.shippingPaise + addons.reduce((a, x) => a + x.paise, 0);
  const prefix = str(settings, "invoicePrefix");
  return {
    number: `${prefix}${order.number}`, date: order.createdAt,
    seller: { name: str(settings, "legalName") || store.name, gstin: str(settings, "gstin") || store.settings.gstin || "", address: store.settings.address ?? "", state: store.settings.state ?? "", email: store.settings.email ?? "", phone: store.settings.phone ?? "" },
    buyer: order.customer, interState, placeOfSupply: order.customer.state, lines, shipping: order.shippingPaise, addons, discount: order.discountPaise,
    roundOff: order.totalPaise - computed, taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), igst: sum("igst"), total: order.totalPaise,
    paymentLabel: order.payment.method === "cod" ? "Cash on delivery" : `Paid online (${order.payment.method.toUpperCase()})`, footer: str(settings, "footerNote"),
  };
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const inr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A complete, print-ready HTML page (its own document: no store header or footer on the printout). */
export function invoiceHtml(inv: Invoice, nonce: string): string {
  const cols = inv.interState ? "<th>IGST</th>" : "<th>CGST</th><th>SGST</th>";
  const rows = inv.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.title)}<br><small>${esc(l.variant)}</small></td><td>${esc(l.hsn || "—")}</td><td class="r">${l.qty}</td><td class="r">${inr(l.taxable)}</td><td class="r">${l.rate}%</td>${inv.interState ? `<td class="r">${inr(l.igst)}</td>` : `<td class="r">${inr(l.cgst)}</td><td class="r">${inr(l.sgst)}</td>`}<td class="r">${inr(l.total)}</td></tr>`).join("");
  const extra = [
    ...(inv.discount > 0 ? [["Discount (applied above)", `−${inr(inv.discount)}`]] : []),
    ["Shipping", inv.shipping ? inr(inv.shipping) : "Free"],
    ...inv.addons.map((a) => [esc(a.label), inr(a.paise)]),
    ...(inv.roundOff ? [["Round off", inr(inv.roundOff)]] : []),
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Tax invoice ${esc(inv.number)}</title>
<style>
*{box-sizing:border-box}body{font:14px/1.5 system-ui,sans-serif;color:#16202A;margin:0;background:#f3f4f6}
.page{max-width:820px;margin:24px auto;background:#fff;padding:32px;border:1px solid #e5e7eb}
h1{font-size:22px;margin:0}.top{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap}.muted{color:#6b7280}
table{width:100%;border-collapse:collapse;margin-top:20px}th,td{padding:8px;border-bottom:1px solid #e5e7eb;text-align:left;vertical-align:top}th{background:#f9fafb;font-size:12px;text-transform:uppercase;letter-spacing:.03em}
.r{text-align:right;font-variant-numeric:tabular-nums}small{color:#6b7280}.totals{margin:16px 0 0 auto;width:320px}.totals div{display:flex;justify-content:space-between;padding:4px 0}
.grand{border-top:2px solid #16202A;font-weight:700;font-size:16px;margin-top:6px;padding-top:8px!important}
.bar{max-width:820px;margin:16px auto 0;text-align:right}button{font:inherit;padding:8px 16px;border:0;border-radius:8px;background:#0f766e;color:#fff;cursor:pointer}
@media print{body{background:#fff}.page{margin:0;border:0;padding:0}.bar{display:none}}
</style></head><body>
<div class="bar"><button id="print" type="button">Print / save as PDF</button></div>
<div class="page">
<div class="top"><div><h1>Tax invoice</h1><div class="muted">Invoice no. <b>${esc(inv.number)}</b><br>Date ${esc(new Date(inv.date).toLocaleDateString("en-IN", { dateStyle: "medium" }))}</div></div>
<div style="text-align:right"><b>${esc(inv.seller.name)}</b><br>${esc(inv.seller.address)}<br>${inv.seller.state ? esc(inv.seller.state) + "<br>" : ""}${inv.seller.gstin ? `GSTIN <b>${esc(inv.seller.gstin)}</b><br>` : ""}${esc(inv.seller.email)} ${esc(inv.seller.phone)}</div></div>
<p><span class="muted">Billed and shipped to</span><br><b>${esc(inv.buyer.name)}</b><br>${esc(inv.buyer.address)}, ${esc(inv.buyer.city)} ${esc(inv.buyer.pincode)}<br>${esc(inv.buyer.state)} · ${esc(inv.buyer.phone)}<br><span class="muted">Place of supply: ${esc(inv.placeOfSupply)} · ${esc(inv.paymentLabel)}</span></p>
<table><thead><tr><th>#</th><th>Item</th><th>HSN</th><th class="r">Qty</th><th class="r">Taxable</th><th class="r">GST</th>${cols}<th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<div class="totals"><div><span>Taxable value</span><span>${inr(inv.taxable)}</span></div>
${inv.interState ? `<div><span>IGST</span><span>${inr(inv.igst)}</span></div>` : `<div><span>CGST</span><span>${inr(inv.cgst)}</span></div><div><span>SGST</span><span>${inr(inv.sgst)}</span></div>`}
${extra.map(([k, v]) => `<div><span>${k}</span><span>${v}</span></div>`).join("")}
<div class="grand"><span>Total</span><span>${inr(inv.total)}</span></div></div>
${inv.footer ? `<p class="muted" style="margin-top:28px">${esc(inv.footer)}</p>` : ""}
</div>
<script nonce="${esc(nonce)}">document.getElementById("print").addEventListener("click",function(){window.print()})</script>
</body></html>`;
}
