import { NextResponse } from "next/server";
import { pluginSettingsOf } from "@/lib/services";
import { resolveStore } from "@/lib/storefront";
import { on } from "@/lib/plugins/registry";

/** robots.txt for the SEO Booster plugin: keeps checkout, cart and account pages out of search results and points to the sitemap. */
export async function GET(req: Request, { params }: { params: Promise<{ store: string }> }) {
  const { store, base, open, preview } = await resolveStore((await params).store, { closedOk: true });
  if (!open || preview) return new NextResponse("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const seo = await pluginSettingsOf(store, "seo-booster");
  if (!seo) return new NextResponse("Not found", { status: 404 });
  const host = req.headers.get("host") ?? new URL(req.url).host;
  const proto = req.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const body = on(seo, "hideFromSearch")
    ? "User-agent: *\nDisallow: /\n"
    : `User-agent: *\nDisallow: ${base}/cart\nDisallow: ${base}/checkout\nDisallow: ${base}/account\nDisallow: ${base}/orders\n\nSitemap: ${proto}://${host}${base}/sitemap.xml\n`;
  return new NextResponse(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
