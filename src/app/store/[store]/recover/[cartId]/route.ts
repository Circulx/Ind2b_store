import { NextResponse } from "next/server";
import { adoptCart, resolveStore } from "@/lib/storefront";
import { ipFrom, rateLimit } from "@/lib/security";

/**
 * Abandoned Cart Recovery link: /recover/<cartId>. The merchant sends it to a shopper who left items behind;
 * it puts that cart back in the shopper's browser and opens the cart page.
 */
export async function GET(req: Request, { params }: { params: Promise<{ store: string; cartId: string }> }) {
  const { store: slug, cartId } = await params;
  const { store, base } = await resolveStore(slug);
  const limit = await rateLimit(`recover:${store.id}:${ipFrom(req.headers)}`, 30, 10 * 60);
  const ok = store.installedApps.includes("abandoned-cart") && limit.ok && (await adoptCart(store.id, cartId));
  return new NextResponse(null, { status: 303, headers: { Location: `${base}/${ok ? "cart" : ""}`, "Cache-Control": "no-store" } });
}
