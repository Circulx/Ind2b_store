import { NextResponse } from "next/server";
import { listCollections, listProducts, pluginSettingsOf } from "@/lib/services";
import { resolveStore } from "@/lib/storefront";
import { on } from "@/lib/plugins/registry";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Sitemap for the SEO Booster plugin: home, collections, the merchant's own pages and active products. */
export async function GET(req: Request, { params }: { params: Promise<{ store: string }> }) {
  const { store, base } = await resolveStore((await params).store);
  const seo = await pluginSettingsOf(store, "seo-booster");
  if (!seo || on(seo, "hideFromSearch")) return new NextResponse("Not found", { status: 404 });
  const host = req.headers.get("host") ?? new URL(req.url).host;
  const proto = req.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const root = `${proto}://${host}${base}`;
  const [products, collections] = await Promise.all([listProducts(store.id, { activeOnly: true }), listCollections(store.id)]);
  const urls = [
    { loc: `${root}/` },
    ...collections.map((c) => ({ loc: `${root}/collections/${c.handle}` })),
    ...(store.theme.customPages ?? []).map((p) => ({ loc: `${root}/pages/${p.handle}` })),
    ...products.map((p) => ({ loc: `${root}/products/${p.handle}`, lastmod: p.createdAt.slice(0, 10) })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${"lastmod" in u ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`;
  return new NextResponse(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
