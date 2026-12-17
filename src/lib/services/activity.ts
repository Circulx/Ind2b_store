import "server-only";
import { connectDb } from "../db/connect";
import {
  AuditLogModel, CartModel, CustomerModel, OrderModel, ProductModel, QuoteRequestModel, ReviewModel, SessionModel, StoreModel, SubscriberModel, UserModel,
} from "../db/models";
import { redactAuditTarget } from "../security/privacy";
import type { Role } from "../types";
import { storeNames, userLabels } from "./platform";

/**
 * Everything happening on the platform, for the super admin (call only after requireSuperAdminPortal()).
 * New orders, carts, accounts, products, reviews and leads are read from their own collections, so past
 * activity shows too; changes made by store owners and staff come from the audit log.
 * Merchant data (customer names, product titles, amounts) is returned in `sealed`: pages must show it with <Sealed>.
 */
type Raw = Record<string, unknown> & { _id: unknown };
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : String(d ?? ""));
const s = (v: unknown) => String(v ?? "");

export const ACTIVITY_TYPES = {
  order: "New orders", cart: "Shopping carts", manage: "Store changes", store: "New stores", product: "New products",
  account: "New accounts", shopper: "New shoppers", signin: "Sign-ins", review: "Reviews", lead: "Quote requests & subscribers", staff: "Super admin actions",
} as const;
export type ActivityType = keyof typeof ACTIVITY_TYPES;
export type Activity = {
  id: string; type: ActivityType; at: string; text: string; who?: string; href?: string;
  storeId?: string; storeName?: string; sealed?: { value: unknown; kind: "text" | "money" }[];
};

const OWNER_TEXT: Record<string, string> = {
  order_status: "Changed an order's status", order_shipped: "Added courier and tracking to an order",
  product_edited: "Edited a product", product_deleted: "Deleted a product", product_status: "Changed a product's visibility",
  discount_created: "Created a discount code", discount_deleted: "Deleted a discount code", discount_switched: "Switched a discount code on or off",
  plugin_installed: "Installed a plugin", plugin_removed: "Removed a plugin", plugin_settings: "Changed plugin settings",
  review_moderated: "Moderated a review", quote_status: "Updated a quote request", template_applied: "Applied a template", design_published: "Published the store design",
  domain_connected: "Connected a custom domain", domain_removed: "Removed the custom domain", settings_saved: "Saved store settings",
  plan_changed: "Changed the store plan", kyc_submitted: "Sent KYC documents for review", logo_changed: "Changed the logo",
};
const STAFF_TEXT: Record<string, string> = {
  "store.suspend": "Suspended the store", "store.restore": "Restored the store", "store.status_changed": "Changed the store status", "store.plan_changed": "Changed the store plan",
  "store.profile_edited": "Edited store details", "store.owner_transferred": "Transferred the store to a new owner", "store.deleted": "Deleted a store",
  "kyc.approve": "Approved KYC", "kyc.reject": "Rejected KYC", "kyc.reset": "Reset KYC", "kyc.document_viewed": "Downloaded a KYC document",
  "order.status_override": "Changed an order's status", "order.payment_status_set": "Changed an order's payment status",
  "privacy.revealed": "Revealed merchant data", "privacy.hidden": "Encrypted merchant data again",
  "user.role_changed": "Changed an account's role", "user.disabled": "Disabled an account", "user.enabled": "Enabled an account", "user.deleted": "Deleted an account", "user.password_set": "Set an account's password",
};
/** "template.created" → "Template created" for actions without their own text. */
const plain = (action: string) => { const t = action.replace(/[._]/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
/** Already in the feed from their own collection. */
const DUPLICATES = ["store.created", "user.merchant_created", "user.staff_created"];
const ROLE: Record<Role, string> = { merchant: "merchant", admin: "admin", superadmin: "super admin" };

function changeDetail(d: Record<string, unknown>) {
  const parts = [s(d.orderId || d.productId || d.appId || d.templateId || d.host), d.from && d.to ? `${s(d.from)} → ${s(d.to)}` : d.to ? `→ ${s(d.to)}` : ""];
  return parts.filter(Boolean).join(" · ");
}

export async function platformActivity(f: { type?: ActivityType; storeId?: string; limit?: number } = {}): Promise<Activity[]> {
  await connectDb();
  const limit = Math.min(300, f.limit ?? 100);
  const want = (t: ActivityType) => !f.type || f.type === t;
  const byStore = f.storeId ? { storeId: String(f.storeId) } : {};
  const none = Promise.resolve([] as Raw[]);
  const newest = { createdAt: -1 } as const;
  const audits = (kind: "owner" | "staff" | "auth") => {
    const action = kind === "owner" ? { $regex: "^owner\\." } : kind === "auth" ? { $regex: "^auth\\." } : { $not: /^(owner|auth)\./, $nin: DUPLICATES };
    const store = f.storeId ? { $or: [{ target: String(f.storeId) }, { "detail.storeId": String(f.storeId) }] } : {};
    return AuditLogModel.find({ action, ...store }).sort({ at: -1 }).limit(limit).lean<Raw[]>();
  };
  const [orders, carts, stores, products, users, shoppers, shopperSessions, reviews, quotes, subs, owner, staff, auth] = await Promise.all([
    want("order") ? OrderModel.find(byStore, { number: 1, storeId: 1, totalPaise: 1, "customer.name": 1, createdAt: 1 }).sort(newest).limit(limit).lean<Raw[]>() : none,
    want("cart") ? CartModel.find({ ...byStore, "items.0": { $exists: true } }, { storeId: 1, items: 1, updatedAt: 1 }).sort({ updatedAt: -1 }).limit(limit).lean<Raw[]>() : none,
    want("store") ? StoreModel.find(f.storeId ? { _id: String(f.storeId) } : {}, { ownerId: 1, createdAt: 1 }).sort(newest).limit(limit).lean<Raw[]>() : none,
    want("product") ? ProductModel.find(byStore, { title: 1, storeId: 1, createdAt: 1 }).sort(newest).limit(limit).lean<Raw[]>() : none,
    want("account") && !f.storeId ? UserModel.find({}, { name: 1, role: 1, createdAt: 1 }).sort(newest).limit(limit).lean<Raw[]>() : none,
    want("shopper") ? CustomerModel.find(byStore, { name: 1, storeId: 1, createdAt: 1 }).sort(newest).limit(limit).lean<Raw[]>() : none,
    want("signin") ? SessionModel.find({ kind: "customer", ...byStore }, { storeId: 1, createdAt: 1 }).sort(newest).limit(limit).lean<Raw[]>() : none,
    want("review") ? ReviewModel.find(byStore, { storeId: 1, rating: 1, status: 1, name: 1, createdAt: 1 }).sort(newest).limit(limit).lean<Raw[]>() : none,
    want("lead") ? QuoteRequestModel.find(byStore, { storeId: 1, product: 1, status: 1, createdAt: 1 }).sort(newest).limit(limit).lean<Raw[]>() : none,
    want("lead") ? SubscriberModel.find(byStore, { storeId: 1, email: 1, createdAt: 1 }).sort(newest).limit(limit).lean<Raw[]>() : none,
    want("manage") ? audits("owner") : none,
    want("staff") ? audits("staff") : none,
    want("signin") && !f.storeId ? audits("auth") : none,
  ]);

  const out: Activity[] = [];
  const add = (type: ActivityType, r: Raw, at: unknown, rest: Omit<Activity, "id" | "type" | "at">) => out.push({ id: `${type}:${s(r._id)}`, type, at: iso(at), ...rest });
  for (const r of orders) add("order", r, r.createdAt, { text: `Order #${s(r.number)} placed`, href: `/superadmin/orders/${s(r._id)}`, storeId: s(r.storeId), sealed: [{ value: (r.customer as { name?: string } | undefined)?.name, kind: "text" }, { value: r.totalPaise, kind: "money" }] });
  for (const r of carts) { const n = (r.items as { qty: number }[]).reduce((a, i) => a + i.qty, 0); add("cart", r, r.updatedAt, { text: `Cart with ${n} item${n === 1 ? "" : "s"}`, storeId: s(r.storeId) }); }
  for (const r of stores) add("store", r, r.createdAt, { text: "Store created", who: s(r.ownerId), href: `/superadmin/stores/${s(r._id)}`, storeId: s(r._id) });
  for (const r of products) add("product", r, r.createdAt, { text: "Product added", storeId: s(r.storeId), sealed: [{ value: r.title, kind: "text" }] });
  for (const r of users) add("account", r, r.createdAt, { text: `New ${ROLE[r.role as Role] ?? s(r.role)} account`, who: s(r.name), href: `/superadmin/users/${s(r._id)}` });
  for (const r of shoppers) add("shopper", r, r.createdAt, { text: "Shopper registered", storeId: s(r.storeId), sealed: [{ value: r.name, kind: "text" }] });
  for (const r of shopperSessions) out.push({ id: `signin:${out.length}`, type: "signin", at: iso(r.createdAt), text: "Shopper signed in", storeId: s(r.storeId) });   // never expose a session id
  for (const r of reviews) add("review", r, r.createdAt, { text: `${s(r.rating)}-star review (${s(r.status)})`, storeId: s(r.storeId), sealed: [{ value: r.name, kind: "text" }] });
  for (const r of quotes) add("lead", r, r.createdAt, { text: `Quote request (${s(r.status)})`, storeId: s(r.storeId), sealed: [{ value: r.product, kind: "text" }] });
  for (const r of subs) add("lead", r, r.createdAt, { text: "Newsletter subscriber", storeId: s(r.storeId), sealed: [{ value: r.email, kind: "text" }] });
  for (const r of owner) {
    const key = s(r.action).slice("owner.".length), more = changeDetail((r.detail ?? {}) as Record<string, unknown>);
    add("manage", r, r.at, { text: `${OWNER_TEXT[key] ?? key}${more ? ` · ${more}` : ""}`, who: s(r.actorName), storeId: s(r.target) });
  }
  for (const r of staff) {
    const target = redactAuditTarget(s(r.action), s(r.target)), sid = /^st_/.test(target) ? target.split(":")[0]! : s((r.detail as Record<string, unknown> | undefined)?.storeId);
    add("staff", r, r.at, { text: `${STAFF_TEXT[s(r.action)] ?? plain(s(r.action))}${target && target !== sid ? ` · ${target}` : ""}`, who: s(r.actorName), storeId: sid || undefined });
  }
  for (const r of auth) add("signin", r, r.at, { text: s(r.action) === "auth.password_reset_by_email" ? "Reset their password by email" : "Signed in", who: s(r.actorName), href: `/superadmin/users/${s(r.target)}` });

  const list = out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  const [names, owners] = await Promise.all([storeNames(list.flatMap((a) => (a.storeId ? [a.storeId] : []))), userLabels(list.flatMap((a) => (a.type === "store" && a.who ? [a.who] : [])))]);
  return list.map((a) => ({ ...a, storeName: a.storeId ? names.get(a.storeId)?.name ?? a.storeId : undefined, who: a.type === "store" && a.who ? owners.get(a.who)?.name ?? a.who : a.who }));
}

/** Midnight in India, whatever time zone the server runs in. */
const todayIST = () => { const o = 5.5 * 36e5, d = 864e5; return new Date(Math.floor((Date.now() + o) / d) * d - o); };
export const ONLINE_MINUTES = 15;

/** What is going on right now, and what waits for someone. */
export async function liveNow() {
  await connectDb();
  const today = { $gte: todayIST() };
  const online = { $gte: new Date(Date.now() - ONLINE_MINUTES * 60_000) };
  const valid = { expiresAt: { $gt: new Date() }, lastSeenAt: online };
  const [platform, shoppers, carts, orders, newStores, accounts, newShoppers, products, reviews, quotes, domains, soldOut] = await Promise.all([
    SessionModel.find({ ...valid, kind: { $ne: "customer" } }, { userId: 1, role: 1 }).lean(),
    SessionModel.distinct("userId", { ...valid, kind: "customer" }),
    CartModel.countDocuments({ updatedAt: online, "items.0": { $exists: true } }),
    OrderModel.find({ createdAt: today }, { totalPaise: 1, status: 1 }).lean(),
    StoreModel.countDocuments({ createdAt: today }), UserModel.countDocuments({ createdAt: today }), CustomerModel.countDocuments({ createdAt: today }), ProductModel.countDocuments({ createdAt: today }),
    ReviewModel.countDocuments({ status: "pending" }), QuoteRequestModel.countDocuments({ status: "new" }), StoreModel.find({ "customDomain.status": "pending" }, { _id: 1 }).lean(),
    ProductModel.countDocuments({ status: "active", variants: { $not: { $elemMatch: { stock: { $gt: 0 } } } } }),
  ]);
  const people = (role: Role) => new Set(platform.filter((p) => p.role === role).map((p) => p.userId)).size;
  return {
    online: { admins: people("admin"), merchants: people("merchant"), superadmins: people("superadmin"), shoppers: shoppers.length },
    carts, newStores, accounts, newShoppers, products, reviews, quotes, domains: domains.map((d) => s(d._id)), soldOut,
    orders: orders.length, salesPaise: orders.filter((o) => o.status !== "cancelled" && o.status !== "returned").reduce((a, o) => a + o.totalPaise, 0),
  };
}

/** Every store with its owner and workload, busiest (last 7 days) first. */
export async function storesPulse(limit = 12) {
  await connectDb();
  const week = new Date(Date.now() - 7 * 864e5);
  const [stores, orders, products] = await Promise.all([
    StoreModel.find({}, { name: 1, ownerId: 1, status: 1, createdAt: 1 }).lean<Raw[]>(),
    OrderModel.aggregate<{ _id: string; week: number; open: number; last: Date }>([{ $group: { _id: "$storeId", week: { $sum: { $cond: [{ $gte: ["$createdAt", week] }, 1, 0] } }, open: { $sum: { $cond: [{ $eq: ["$status", "unfulfilled"] }, 1, 0] } }, last: { $max: "$createdAt" } } }]),
    ProductModel.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$storeId", n: { $sum: 1 } } }]),
  ]);
  const o = new Map(orders.map((r) => [r._id, r])), p = new Map(products.map((r) => [r._id, r.n]));
  const rows = stores.map((st) => {
    const id = s(st._id), x = o.get(id);
    return { id, name: s(st.name), ownerId: s(st.ownerId), status: s(st.status), createdAt: iso(st.createdAt), week: x?.week ?? 0, open: x?.open ?? 0, lastOrderAt: x ? iso(x.last) : undefined, products: p.get(id) ?? 0 };
  }).sort((a, b) => b.week - a.week || b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  const owners = new Map((await UserModel.find({ _id: { $in: [...new Set(rows.map((r) => r.ownerId))] } }, { name: 1, role: 1 }).lean()).map((u) => [u._id, { name: u.name, role: u.role }]));
  return rows.map((r) => ({ ...r, owner: owners.get(r.ownerId) }));
}
