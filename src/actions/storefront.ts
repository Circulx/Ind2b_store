"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { emitPluginEvent } from "@/lib/plugins/runtime";
import { z } from "zod";
import {
  addonOffers, cartTotals, chosenAddons, createOrder, getOrderByNumberAndEmail, getProduct, getStorePlugins, loyaltyBalance, loyaltyEarned, loyaltyOffer, pluginSettingsOf, recordLoyalty, setCartContact, unitPrice,
} from "@/lib/services";
import { notifyOrderPlaced } from "@/lib/order-notify";
import { orderAccessToken, orderViewPath } from "@/lib/storefront/order-access";
import { cartLines, clearCart, currentCartId, currentDiscount, discountCookie, readCart, resolveStore, setCartDiscount, writeCart } from "@/lib/storefront";
import { ipFrom, rateLimit } from "@/lib/security";
import { getCustomerSession } from "@/lib/auth/customer";



export async function addToCart(storeParam: string, formData: FormData) {
  const { store, base } = await resolveStore(storeParam);
  const productId = String(formData.get("productId") ?? "");
  const variantId = String(formData.get("variantId") ?? "");
  const qty = Math.max(1, Math.min(999, Math.floor(Number(formData.get("qty")) || 1)));
  const product = await getProduct(store.id, productId);
  const variant = product?.variants.find((v) => v.id === variantId);
  if (!product || !variant || product.status !== "active") return;
  const cart = await readCart(store.id);
  const existing = cart.find((i) => i.variantId === variantId);
  const nextQty = Math.min((existing?.qty ?? 0) + qty, variant.stock);
  if (nextQty <= 0) redirect(`${base}/products/${product.handle}?soldout=1`);
  await writeCart(store.id, [...cart.filter((i) => i.variantId !== variantId), { productId, variantId, qty: nextQty }]);
  redirect(`${base}/cart`);
}

export async function updateCartLine(storeParam: string, variantId: string, qty: number) {
  const { store } = await resolveStore(storeParam);
  const cart = await readCart(store.id);
  await writeCart(store.id, qty <= 0 ? cart.filter((i) => i.variantId !== variantId) : cart.map((i) => (i.variantId === variantId ? { ...i, qty: Math.min(qty, 999) } : i)));
}

export async function applyDiscount(storeParam: string, formData: FormData) {
  const { store, base } = await resolveStore(storeParam);
  const code = String(formData.get("code") ?? "").trim().toUpperCase().slice(0, 30);
  await setCartDiscount(store.id, code || null);       // saved on the cart in MongoDB
  (await cookies()).delete(discountCookie(store.id));   // remove the cookie used by earlier versions
  redirect(`${base}/cart`);
}


const checkoutSchema = z.object({
  email: z.string().email("Enter a valid email."),
  phone: z.string().regex(/^(\+91[\s-]?)?[6-9]\d{4}\s?\d{5}$/, "Enter a 10-digit Indian mobile number."),
  name: z.string().trim().min(2, "Enter your full name."),
  address: z.string().trim().min(8, "Enter your full address."),
  city: z.string().trim().min(2, "Enter your city."),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit pincode."),
  state: z.string().min(2, "Choose your state."),
  payment: z.enum(["upi", "card", "netbanking", "cod"]),
});
export type CheckoutState = { errors?: Record<string, string>; values?: Record<string, string> };

/**
 * Places the order. Online payment is simulated as successful: connect Razorpay
 * (create a Razorpay order here, open Razorpay Checkout in the browser, mark the
 * order paid from the verified webhook) before taking real payments.
 */
export async function placeOrder(storeParam: string, _prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const { store, base } = await resolveStore(storeParam);
  const limit = await rateLimit(`checkout:${store.id}:${ipFrom(await headers())}`, 20, 10 * 60);
  if (!limit.ok) return { errors: { form: "Too many attempts. Please wait a few minutes and try again." } };
  const checkoutToken = String(formData.get("checkoutToken") ?? "");
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(checkoutToken)) return { errors: { form: "Your checkout session expired. Refresh the page and try again." } };
  const values = Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v).slice(0, 300)]));
  const parsed = checkoutSchema.safeParse(values);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, values };
  }
  const d = parsed.data;
  if (d.payment === "cod" && !store.installedApps.includes("cod")) return { errors: { payment: "Cash on delivery is not available." }, values };
  if (d.payment !== "cod" && !store.installedApps.includes("razorpay")) return { errors: { payment: "Online payment is not available." }, values };

  const lines = await cartLines(store);
  if (lines.length === 0) redirect(`${base}/cart`);
  const [disc, shopper, plugins, loyaltySettings] = await Promise.all([currentDiscount(store.id), getCustomerSession(store.id), getStorePlugins(store), pluginSettingsOf(store, "loyalty-points")]);
  const items = lines.map((l) => ({ product: l.product, variant: l.variant, qty: l.item.qty }));
  const b2b = store.installedApps.includes("b2b-wholesale");
  // Checkout add-ons (gift wrap…): prices come from the plugin settings, never from the form.
  const addons = chosenAddons(addonOffers(plugins), formData);
  const addonsPaise = addons.reduce((a, x) => a + x.pricePaise, 0);
  const afterCode = cartTotals(items, store.settings, { b2b, discount: disc?.discount, customerState: d.state });
  // Loyalty Points: a signed-in shopper can pay part of the order with points (recomputed here, never trusted from the form).
  let redeemedPoints = 0, loyaltyDiscount = 0;
  if (loyaltySettings && shopper && formData.get("useLoyalty") === "on") {
    const offer = loyaltyOffer(loyaltySettings, await loyaltyBalance(store.id, shopper.customerId), afterCode.subtotalPaise - afterCode.discountPaise);
    redeemedPoints = offer.points; loyaltyDiscount = offer.discountPaise;
  }
  const t = cartTotals(items, store.settings, { b2b, discount: disc?.discount, customerState: d.state, extraDiscountPaise: loyaltyDiscount, addonsPaise });
  const earnedPoints = loyaltySettings && shopper ? loyaltyEarned(loyaltySettings, t.subtotalPaise - t.discountPaise) : 0;

  let order;
  try {
    order = await createOrder(store.id, {
      customer: { name: d.name, email: d.email, phone: d.phone, address: d.address, city: d.city, pincode: d.pincode, state: d.state },
      lines: lines.map((l) => ({ productId: l.product.id, variantId: l.variant.id, title: l.product.title, variantTitle: l.variant.title, qty: l.item.qty, unitPricePaise: unitPrice(l.product, l.variant, l.item.qty, b2b), imageUrl: l.product.images[0]?.url })),
      subtotalPaise: t.subtotalPaise, shippingPaise: t.shippingPaise, discountPaise: t.discountPaise, taxPaise: t.taxPaise, totalPaise: t.totalPaise,
      payment: { method: d.payment, status: d.payment === "cod" ? "cod" : "paid" },
      discountCode: afterCode.discountPaise > 0 ? disc?.code : undefined,
      checkoutToken,
      ...(shopper ? { customerId: shopper.customerId } : {}),
      ...(addons.length ? { addons } : {}),
      ...(redeemedPoints > 0 || earnedPoints > 0 ? { loyalty: { redeemedPoints, discountPaise: loyaltyDiscount, earnedPoints } } : {}),
    });
    if (shopper && (redeemedPoints > 0 || earnedPoints > 0)) await recordLoyalty(store.id, shopper.customerId, order!.id, redeemedPoints, earnedPoints);
  } catch (e) {
    const msg = e instanceof Error && e.message.startsWith("out_of_stock:") ? `${e.message.slice(13)} just sold out. Update your cart.` : "We couldn't place the order. Please try again.";
    return { errors: { form: msg }, values };
  }
  const cartId = await currentCartId(store.id);
  const placed = order;
  after(async () => {
    await emitPluginEvent(store, { type: "order.placed", order: placed, cartId });
    await notifyOrderPlaced(store, placed);
  });
  await clearCart(store.id);
  const jar = await cookies();
  jar.delete(discountCookie(store.id));
  jar.set(`last_order_${store.id}`, order.id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 });
  const token = orderAccessToken(store.id, order.id);
  redirect(`${base}${orderViewPath(order.id, token)}`);
}

export type TrackOrderState = { errors?: Record<string, string>; values?: Record<string, string> };

/** Guest track order: email + order number → signed order page. */
export async function trackOrderAction(storeParam: string, _prev: TrackOrderState, formData: FormData): Promise<TrackOrderState> {
  const { store, base } = await resolveStore(storeParam);
  const limit = await rateLimit(`track:${store.id}:${ipFrom(await headers())}`, 30, 10 * 60);
  if (!limit.ok) return { errors: { form: "Too many tries. Wait a few minutes and try again." } };
  const values = { email: String(formData.get("email") ?? "").trim(), orderNumber: String(formData.get("orderNumber") ?? "").trim().replace(/^#/, "") };
  const email = z.string().email("Enter the email you used at checkout.").safeParse(values.email);
  const num = z.coerce.number().int().min(1001, "Enter your order number (e.g. 1042).").safeParse(values.orderNumber);
  const errors: Record<string, string> = {};
  if (!email.success) errors.email = email.error.issues[0]?.message ?? "Invalid email";
  if (!num.success) errors.orderNumber = num.error.issues[0]?.message ?? "Invalid number";
  if (Object.keys(errors).length || !num.success || !email.success) return { errors, values };
  const order = await getOrderByNumberAndEmail(store.id, num.data, email.data);
  if (!order) return { errors: { form: "We could not find an order with that email and number. Check and try again." }, values };
  const token = orderAccessToken(store.id, order.id);
  redirect(`${base}${orderViewPath(order.id, token)}`);
}

/**
 * Abandoned Cart Recovery: remembers the email / phone a shopper typed at checkout on their cart, so the
 * merchant can send a reminder if they leave. Does nothing unless the plugin is installed.
 */
export async function captureCartContact(storeParam: string, contact: { email?: string; phone?: string; name?: string }) {
  const { store } = await resolveStore(storeParam);
  if (!store.installedApps.includes("abandoned-cart")) return;
  if (!(await rateLimit(`cartcontact:${store.id}:${ipFrom(await headers())}`, 40, 10 * 60)).ok) return;
  const parsed = z.object({
    email: z.string().trim().toLowerCase().max(254).email().optional().catch(undefined),
    phone: z.string().regex(/^(\+91[\s-]?)?[6-9]\d{4}\s?\d{5}$/).optional().catch(undefined),
    name: z.string().trim().min(2).max(80).optional().catch(undefined),
  }).safeParse(contact);
  if (!parsed.success || (!parsed.data.email && !parsed.data.phone)) return;
  const cartId = await currentCartId(store.id);
  if (!cartId) return;
  await setCartContact(store.id, cartId, { ...parsed.data });
  if (parsed.data.email) after(() => emitPluginEvent(store, { type: "cart.contact", cartId }));
}
