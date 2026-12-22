import "server-only";
import { randomBytes } from "node:crypto";
import { cache } from "react";
import { connectDb } from "../db/connect";
import { CartModel, CustomerModel, LoyaltyModel, OrderModel, ProductModel, ReviewModel, type LoyaltyDoc, type ReviewDoc } from "../db/models";
import { resolveSettings, num, on, str } from "../plugins/registry";
import { listAllApps } from "./catalog";
import type { AppDef, Order, OrderAddon, OrderShipping, PluginSettings, Review, Store } from "../types";

/**
 * Runtime side of the plugin system: which plugins a store runs (with their effective settings) and the
 * data the built-in plugins keep (reviews, loyalty points, abandoned carts, shipping details).
 * Every query filters on storeId.
 */

/* ================================================================ which plugins a store runs */
export type InstalledPlugin = { app: AppDef; settings: PluginSettings };
const allApps = cache(() => listAllApps());          // one lookup per request

/** Installed plugins that are not rejected. A delisted (in review) plugin keeps running on stores that already installed it. */
export async function getStorePlugins(store: Pick<Store, "installedApps" | "pluginSettings">): Promise<InstalledPlugin[]> {
  if (!store.installedApps.length) return [];
  const apps = await allApps();
  return apps
    .filter((a) => store.installedApps.includes(a.id) && a.status !== "rejected")
    .map((app) => ({ app, settings: resolveSettings(app, store.pluginSettings?.[app.id]) }));
}

/** Effective settings of one plugin, or null when the store has not installed it. */
export async function pluginSettingsOf(store: Pick<Store, "installedApps" | "pluginSettings">, appId: string): Promise<PluginSettings | null> {
  if (!store.installedApps.includes(appId)) return null;
  const app = (await allApps()).find((a) => a.id === appId);
  return app && app.status !== "rejected" ? resolveSettings(app, store.pluginSettings?.[appId]) : null;
}

const newId = (p: string) => `${p}_${randomBytes(9).toString("base64url")}`;
const iso = (d: Date) => d.toISOString();

/* ================================================================ Product Reviews */
const toReview = (r: ReviewDoc): Review => ({
  id: r._id, storeId: r.storeId, productId: r.productId, rating: r.rating, title: r.title, body: r.body, name: r.name,
  verified: r.verified, status: r.status, createdAt: iso(r.createdAt),
  ...(r.reply ? { reply: r.reply, ...(r.repliedAt ? { repliedAt: iso(r.repliedAt) } : {}) } : {}),
});

export async function submitReview(store: Pick<Store, "id">, settings: PluginSettings, input: { productId: string; rating: number; title: string; body: string; name: string; email: string }) {
  await connectDb();
  if (!(await ProductModel.exists({ _id: input.productId, storeId: store.id, status: "active" }))) throw new Error("no_product");
  const email = input.email.trim().toLowerCase();
  const verified = !!email && !!(await OrderModel.exists({
    storeId: store.id, "customer.email": email, "lines.productId": input.productId, status: { $nin: ["cancelled", "returned"] },
  }));
  if (on(settings, "verifiedOnly") && !verified) throw new Error("not_verified");
  if (email && (await ReviewModel.exists({ storeId: store.id, productId: input.productId, email }))) throw new Error("duplicate");
  const id = newId("rv");
  await ReviewModel.create({
    _id: id, storeId: store.id, productId: input.productId, rating: input.rating, title: input.title, body: input.body,
    name: input.name, email, verified, status: on(settings, "autoApprove") ? "approved" : "pending", createdAt: new Date(),
  });
  return { id, email, verified, published: on(settings, "autoApprove") };
}

/** The merchant's public answer to a review; an empty text removes it. */
export async function setReviewReply(storeId: string, id: string, reply: string) {
  await connectDb();
  const res = await ReviewModel.updateOne({ _id: id, storeId }, reply ? { $set: { reply, repliedAt: new Date() } } : { $unset: { reply: 1, repliedAt: 1 } });
  if (res.matchedCount === 0) throw new Error("not_found");
}

/** Rating summary of the whole store: approved reviews only, with how many reviews have each star count. */
export async function reviewStats(storeId: string) {
  await connectDb();
  const [byStars, pending, replied] = await Promise.all([
    ReviewModel.aggregate<{ _id: number; n: number }>([{ $match: { storeId, status: "approved" } }, { $group: { _id: "$rating", n: { $sum: 1 } } }]),
    ReviewModel.countDocuments({ storeId, status: "pending" }),
    ReviewModel.countDocuments({ storeId, status: "approved", reply: { $exists: true } }),
  ]);
  const stars = [1, 2, 3, 4, 5].map((s) => byStars.find((b) => b._id === s)?.n ?? 0);
  const count = stars.reduce((a, b) => a + b, 0);
  const average = count ? Math.round((stars.reduce((a, n, i) => a + n * (i + 1), 0) / count) * 10) / 10 : 0;
  return { stars, count, average, pending, replied };
}

export async function productReviews(storeId: string, productId: string, limit = 30): Promise<{ reviews: Review[]; average: number; count: number }> {
  await connectDb();
  const [rows, agg] = await Promise.all([
    ReviewModel.find({ storeId, productId, status: "approved" }).sort({ createdAt: -1 }).limit(limit).lean(),
    ReviewModel.aggregate<{ avg: number; n: number }>([{ $match: { storeId, productId, status: "approved" } }, { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } }]),
  ]);
  return { reviews: rows.map(toReview), average: agg[0] ? Math.round(agg[0].avg * 10) / 10 : 0, count: agg[0]?.n ?? 0 };
}

/** Store-wide approved reviews (for the home-page reviews section). */
export async function latestApprovedReviews(storeId: string, limit = 6): Promise<Review[]> {
  await connectDb();
  return (await ReviewModel.find({ storeId, status: "approved" }).sort({ createdAt: -1 }).limit(limit).lean()).map(toReview);
}

export async function listReviews(storeId: string, status?: Review["status"]): Promise<Review[]> {
  await connectDb();
  return (await ReviewModel.find({ storeId, ...(status ? { status } : {}) }).sort({ createdAt: -1 }).limit(300).lean()).map(toReview);
}
export async function countPendingReviews(storeId: string) {
  await connectDb();
  return ReviewModel.countDocuments({ storeId, status: "pending" });
}
export async function setReviewStatus(storeId: string, id: string, status: Review["status"] | "delete") {
  await connectDb();
  const res = status === "delete" ? await ReviewModel.deleteOne({ _id: id, storeId }) : await ReviewModel.updateOne({ _id: id, storeId }, { $set: { status } });
  if (!(("matchedCount" in res ? res.matchedCount : res.deletedCount) > 0)) throw new Error("not_found");
}

/* ================================================================ Loyalty Points */
export async function loyaltyBalance(storeId: string, customerId: string): Promise<number> {
  await connectDb();
  const agg = await LoyaltyModel.aggregate<{ total: number }>([{ $match: { storeId, customerId } }, { $group: { _id: null, total: { $sum: "$points" } } }]);
  return Math.max(0, Math.round(agg[0]?.total ?? 0));
}

/**
 * How many points a shopper can use on this order and what they are worth.
 * `payablePaise` is the order value after other discounts (before shipping/tax add-ons).
 */
export function loyaltyOffer(settings: PluginSettings, balance: number, payablePaise: number) {
  const valuePaise = Math.max(0, num(settings, "pointValueRupees") * 100);
  if (valuePaise <= 0 || balance <= 0 || payablePaise <= 0) return { points: 0, discountPaise: 0 };
  const capPaise = Math.floor((payablePaise * Math.min(100, Math.max(1, num(settings, "maxRedeemPct") || 50))) / 100);
  const points = Math.min(balance, Math.floor(capPaise / valuePaise));
  if (points < Math.max(1, num(settings, "minRedeem"))) return { points: 0, discountPaise: 0 };
  return { points, discountPaise: Math.min(capPaise, Math.round(points * valuePaise)) };
}
export function loyaltyEarned(settings: PluginSettings, payablePaise: number) {
  return Math.max(0, Math.floor((payablePaise / 10000) * num(settings, "earnPer100")));
}

export async function recordLoyalty(storeId: string, customerId: string, orderId: string, redeemed: number, earned: number) {
  await connectDb();
  if (await LoyaltyModel.exists({ storeId, orderId, kind: { $in: ["earn", "redeem"] } })) return;   // a double-submitted checkout returns the first order: never credit it twice
  const now = new Date();
  const rows = [
    ...(redeemed > 0 ? [{ _id: newId("lp"), storeId, customerId, points: -redeemed, kind: "redeem" as const, orderId, createdAt: now }] : []),
    ...(earned > 0 ? [{ _id: newId("lp"), storeId, customerId, points: earned, kind: "earn" as const, orderId, createdAt: now }] : []),
  ];
  if (rows.length) await LoyaltyModel.insertMany(rows);
}

/** Loyalty Points overview: members with points, points given and used, and what the open points are worth. */
export async function loyaltyStats(storeId: string) {
  await connectDb();
  const [byKind, balances] = await Promise.all([
    LoyaltyModel.aggregate<{ _id: LoyaltyDoc["kind"]; points: number }>([{ $match: { storeId } }, { $group: { _id: "$kind", points: { $sum: "$points" } } }]),
    LoyaltyModel.aggregate<{ _id: string; total: number }>([{ $match: { storeId } }, { $group: { _id: "$customerId", total: { $sum: "$points" } } }, { $match: { total: { $gt: 0 } } }]),
  ]);
  const kind = (k: LoyaltyDoc["kind"]) => Math.round(byKind.find((b) => b._id === k)?.points ?? 0);
  return { members: balances.length, earned: kind("earn"), redeemed: -kind("redeem"), outstanding: Math.round(balances.reduce((a, b) => a + b.total, 0)) };
}

/** A cancelled or returned order gives redeemed points back and removes the points it earned (once). */
export async function reverseLoyalty(order: Pick<Order, "id" | "storeId" | "customerId" | "loyalty">) {
  if (!order.customerId || !order.loyalty) return;
  await connectDb();
  if (await LoyaltyModel.exists({ storeId: order.storeId, orderId: order.id, kind: "reverse" })) return;
  const net = order.loyalty.redeemedPoints - order.loyalty.earnedPoints;
  if (net === 0) return;
  await LoyaltyModel.create({ _id: newId("lp"), storeId: order.storeId, customerId: order.customerId, points: net, kind: "reverse", orderId: order.id, createdAt: new Date() });
}

/* ================================================================ Checkout add-ons (config plugins) */
export type AddonOffer = { appId: string; label: string; description: string; pricePaise: number; collectNote: boolean; noteLabel: string };

export function addonOffers(plugins: InstalledPlugin[]): AddonOffer[] {
  return plugins.filter((p) => p.app.kind === "config" && p.app.pluginType === "checkout-addon" && str(p.settings, "label")).map((p) => ({
    appId: p.app.id, label: str(p.settings, "label"), description: str(p.settings, "description"),
    pricePaise: Math.round(num(p.settings, "priceRupees") * 100), collectNote: on(p.settings, "collectNote"), noteLabel: str(p.settings, "noteLabel") || "Note",
  }));
}

/** The add-ons a shopper ticked (prices always come from the plugin settings, never from the form). */
export function chosenAddons(offers: AddonOffer[], form: FormData): OrderAddon[] {
  return offers.filter((o) => form.get(`addon_${o.appId}`) === "on").map((o) => {
    const note = o.collectNote ? String(form.get(`addonNote_${o.appId}`) ?? "").replace(/\s+/g, " ").trim().slice(0, 200) : "";
    return { appId: o.appId, label: o.label, pricePaise: o.pricePaise, ...(note ? { note } : {}) };
  });
}

/* ================================================================ Abandoned Cart Recovery */
export async function setCartContact(storeId: string, cartId: string, contact: { email?: string; phone?: string; name?: string }) {
  await connectDb();
  await CartModel.updateOne({ _id: cartId, storeId }, { $set: { contact } });
}

export type AbandonedCart = {
  id: string; name: string; email: string; phone: string; updatedAt: string; valuePaise: number; itemCount: number; items: string[]; offerCode?: string;
};
export async function listAbandonedCarts(storeId: string, waitMinutes: number): Promise<AbandonedCart[]> {
  await connectDb();
  const before = new Date(Date.now() - Math.max(10, waitMinutes) * 60_000);
  const carts = await CartModel.find({ storeId, updatedAt: { $lt: before }, "items.0": { $exists: true } }).sort({ updatedAt: -1 }).limit(100).lean();
  if (!carts.length) return [];
  const customerIds = [...new Set(carts.map((c) => c.customerId).filter((x): x is string => !!x))];
  const customers = new Map((customerIds.length ? await CustomerModel.find({ _id: { $in: customerIds }, storeId }).lean() : []).map((c) => [c._id, c]));
  const products = new Map((await ProductModel.find({ _id: { $in: [...new Set(carts.flatMap((c) => c.items.map((i) => i.productId)))] }, storeId }).lean()).map((p) => [p._id, p]));
  const out: AbandonedCart[] = [];
  for (const c of carts) {
    const cust = c.customerId ? customers.get(c.customerId) : undefined;
    const email = c.contact?.email || cust?.email || "";
    const phone = c.contact?.phone || cust?.phone || "";
    if (!email && !phone) continue;
    let value = 0; const items: string[] = [];
    for (const i of c.items) {
      const p = products.get(i.productId);
      const v = p?.variants.find((x) => x.id === i.variantId);
      if (!p || !v) continue;
      value += v.pricePaise * i.qty; items.push(`${p.title} × ${i.qty}`);
    }
    if (!items.length) continue;
    out.push({ id: c._id, name: c.contact?.name || cust?.name || "", email, phone, updatedAt: iso(c.updatedAt), valuePaise: value, itemCount: items.length, items });
  }
  return out;
}

/* ================================================================ Shipping details (Shiprocket) */
export async function setOrderShipping(storeId: string, orderId: string, s: { courier: string; trackingId: string; trackingUrl?: string }) {
  await connectDb();
  const shipping: OrderShipping = { courier: s.courier, trackingId: s.trackingId, ...(s.trackingUrl ? { trackingUrl: s.trackingUrl } : {}), shippedAt: new Date().toISOString() };
  const res = await OrderModel.updateOne({ _id: orderId, storeId }, { $set: { shipping } });
  if (res.matchedCount === 0) throw new Error("not_found");
}
