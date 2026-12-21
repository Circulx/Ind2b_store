import { NextResponse, after } from "next/server";
import { adoptCart, resolveStore } from "@/lib/storefront";
import { isCartId } from "@/lib/services";
import { ipFrom, rateLimit } from "@/lib/security";
import { cartLinkOpened, optOutCart } from "@/lib/plugins/automations/abandoned-cart";

/**
 * Abandoned Cart Recovery link: /recover/<cartId>. Sent in reminder emails (or by the merchant on WhatsApp);
 * it puts that cart back in the shopper's browser and opens the cart page.
 * /recover/<cartId>?stop=1 stops the reminder emails for that cart.
 */
export async function GET(req: Request, { params }: { params: Promise<{ store: string; cartId: string }> }) {
  const { store: slug, cartId } = await params;
  const { store, base } = await resolveStore(slug);
  const limit = await rateLimit(`recover:${store.id}:${ipFrom(req.headers)}`, 30, 10 * 60);
  const go = (path: string) => new NextResponse(null, { status: 303, headers: { Location: `${base}/${path}`, "Cache-Control": "no-store" } });
  if (!limit.ok || !isCartId(cartId)) return go("");
  if (new URL(req.url).searchParams.get("stop") === "1") {
    await optOutCart(store.id, cartId);
    return go("?reminders=off");
  }
  const ok = store.installedApps.includes("abandoned-cart") && (await adoptCart(store.id, cartId));
  if (ok) after(() => cartLinkOpened(store.id, cartId).catch((e) => console.error("[plugins] recover link:", e)));
  return go(ok ? "cart" : "");
}
