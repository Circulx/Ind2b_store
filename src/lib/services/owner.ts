import "server-only";
import { connectDb } from "../db/connect";
import { OrderModel, ProductModel, StoreModel } from "../db/models";
import type { Order, OrderStatus, Product } from "../types";

/**
 * Data for the admin console (/admin): everything ONE admin owns, across their stores.
 * Every function takes the signed-in admin's user id and first resolves the store ids that
 * belong to them; no query here can return another owner's data, whatever filter is passed.
 */
type Raw = Record<string, unknown> & { _id: unknown };
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : String(d ?? ""));
const rx = (q: string) => new RegExp(q.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
const NOT_SOLD: OrderStatus[] = ["cancelled", "returned"];
const DAY = 864e5;
export const LOW_STOCK = 5;
export const OWNER_PAGE_SIZE = 50;

export type OwnedStore = { id: string; name: string; slug: string };

/** The owner's stores (id, name, subdomain), optionally narrowed to one of them. An id they do not own gives an empty list. */
export async function ownedStores(ownerId: string, storeId?: string): Promise<OwnedStore[]> {
  await connectDb();
  const rows = await StoreModel.find({ ownerId: String(ownerId), ...(storeId ? { _id: String(storeId) } : {}) }, { name: 1, slug: 1 }).sort({ createdAt: 1 }).lean();
  return rows.map((s) => ({ id: String(s._id), name: s.name, slug: s.slug }));
}

/** Figures for the sidebar. */
export async function ownerCounts(ownerId: string) {
  const ids = (await ownedStores(ownerId)).map((s) => s.id);
  return { stores: ids.length, toFulfil: ids.length ? await OrderModel.countDocuments({ storeId: { $in: ids }, status: "unfulfilled" }) : 0 };
}

export type StoreFigures = { orders: number; toFulfil: number; salesPaise: number; products: number };
const NO_FIGURES: StoreFigures = { orders: 0, toFulfil: 0, salesPaise: 0, products: 0 };

/** Orders, sales and product counts per store. */
export async function ownerStoreFigures(ids: string[]) {
  await connectDb();
  const map = new Map<string, StoreFigures>(ids.map((id) => [id, { ...NO_FIGURES }]));
  if (!ids.length) return map;
  const [orders, products] = await Promise.all([
    OrderModel.aggregate<{ _id: string; n: number; open: number; sales: number }>([
      { $match: { storeId: { $in: ids } } },
      { $group: { _id: "$storeId", n: { $sum: 1 }, open: { $sum: { $cond: [{ $eq: ["$status", "unfulfilled"] }, 1, 0] } }, sales: { $sum: { $cond: [{ $in: ["$status", NOT_SOLD] }, 0, "$totalPaise"] } } } },
    ]),
    ProductModel.aggregate<{ _id: string; n: number }>([{ $match: { storeId: { $in: ids } } }, { $group: { _id: "$storeId", n: { $sum: 1 } } }]),
  ]);
  for (const o of orders) Object.assign(map.get(o._id)!, { orders: o.n, toFulfil: o.open, salesPaise: o.sales });
  for (const p of products) map.get(p._id)!.products = p.n;
  return map;
}

/** Sales of the last 14 days, all of the owner's stores together. */
export async function ownerSales(ids: string[]) {
  await connectDb();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const from = start.getTime() - 13 * DAY;
  const rows = ids.length ? await OrderModel.find({ storeId: { $in: ids }, createdAt: { $gte: new Date(from) }, status: { $nin: NOT_SOLD } }, { totalPaise: 1, createdAt: 1 }).lean<Raw[]>() : [];
  const days = Array.from({ length: 14 }, (_, i) => ({ label: new Date(from + i * DAY).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), paise: 0 }));
  for (const r of rows) {
    const d = days[Math.floor((new Date(r.createdAt as Date).getTime() - from) / DAY)];
    if (d) d.paise += Number(r.totalPaise ?? 0);
  }
  return { days, todayPaise: days[13]!.paise, totalPaise: days.reduce((a, d) => a + d.paise, 0) };
}

export type OwnerOrder = Order & { storeName: string };
export async function ownerOrders(ownerId: string, f: { q?: string; status?: OrderStatus; storeId?: string; page?: number; limit?: number } = {}) {
  const stores = await ownedStores(ownerId, f.storeId);
  const names = new Map(stores.map((s) => [s.id, s.name]));
  const query: Record<string, unknown> = { storeId: { $in: [...names.keys()] } };
  if (f.status) query.status = f.status;
  if (f.q?.trim()) {
    const r = rx(f.q.replace(/^\s*#/, ""));
    const n = f.q.trim().replace(/^#/, "");
    query.$or = [{ "customer.name": r }, { "customer.email": r }, { "customer.phone": r }, ...(/^\d{1,9}$/.test(n) ? [{ number: Number(n) }] : [])];
  }
  const size = f.limit ?? OWNER_PAGE_SIZE;
  const page = Math.max(1, Math.min(10_000, Math.floor(f.page ?? 1) || 1));
  const [rows, total] = await Promise.all([
    OrderModel.find(query).sort({ createdAt: -1 }).skip((page - 1) * size).limit(size).lean<Raw[]>(),
    OrderModel.countDocuments(query),
  ]);
  const orders: OwnerOrder[] = rows.map(({ _id, createdAt, ...rest }) => {
    const o = rest as unknown as Omit<Order, "id" | "createdAt">;
    return { ...o, id: String(_id), createdAt: iso(createdAt), storeName: names.get(o.storeId) ?? "" };
  });
  return { orders, total, page, pages: Math.max(1, Math.ceil(total / size)) };
}

export type OwnerProduct = Product & { storeName: string; stock: number };
export type ProductFilter = "active" | "draft" | "low";
export async function ownerProducts(ownerId: string, f: { q?: string; filter?: ProductFilter; storeId?: string; page?: number; limit?: number } = {}) {
  const stores = await ownedStores(ownerId, f.storeId);
  const names = new Map(stores.map((s) => [s.id, s.name]));
  const query: Record<string, unknown> = { storeId: { $in: [...names.keys()] } };
  if (f.filter === "active" || f.filter === "draft") query.status = f.filter;
  if (f.filter === "low") { query.status = "active"; query.$expr = { $lte: [{ $sum: "$variants.stock" }, LOW_STOCK] }; }   // total stock across variants
  if (f.q?.trim()) { const r = rx(f.q); query.$or = [{ title: r }, { "variants.sku": r }]; }
  const size = f.limit ?? OWNER_PAGE_SIZE;
  const page = Math.max(1, Math.min(10_000, Math.floor(f.page ?? 1) || 1));
  const [rows, total] = await Promise.all([
    ProductModel.find(query).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * size).limit(size).lean<Raw[]>(),
    ProductModel.countDocuments(query),
  ]);
  const products: OwnerProduct[] = rows.map(({ _id, createdAt, collectionHandle, ...rest }) => {
    const p = rest as unknown as Omit<Product, "id" | "createdAt" | "collection">;
    return { ...p, id: String(_id), createdAt: iso(createdAt), collection: String(collectionHandle ?? "all"), storeName: names.get(p.storeId) ?? "", stock: (p.variants ?? []).reduce((a, v) => a + v.stock, 0) };
  });
  return { products, total, page, pages: Math.max(1, Math.ceil(total / size)) };
}

export type OwnerCustomer = { email: string; storeId: string; storeName: string; name: string; phone: string; city: string; orders: number; spentPaise: number; lastOrderAt: string };
/** Customers who ordered from the owner's stores (one row per store and email), biggest spenders first. */
export async function ownerCustomers(ownerId: string, f: { q?: string; storeId?: string; limit?: number } = {}): Promise<OwnerCustomer[]> {
  const stores = await ownedStores(ownerId, f.storeId);
  const names = new Map(stores.map((s) => [s.id, s.name]));
  if (!names.size) return [];
  const r = f.q?.trim() ? rx(f.q) : null;
  const rows = await OrderModel.aggregate<{ _id: { s: string; e: string }; name: string; phone: string; city: string; orders: number; spent: number; last: Date }>([
    { $match: { storeId: { $in: [...names.keys()] }, ...(r ? { $or: [{ "customer.name": r }, { "customer.email": r }, { "customer.phone": r }] } : {}) } },
    { $sort: { createdAt: -1 } },
    { $group: {
      _id: { s: "$storeId", e: "$customer.email" }, name: { $first: "$customer.name" }, phone: { $first: "$customer.phone" }, city: { $first: "$customer.city" },
      orders: { $sum: 1 }, spent: { $sum: { $cond: [{ $in: ["$status", NOT_SOLD] }, 0, "$totalPaise"] } }, last: { $first: "$createdAt" },
    } },
    { $sort: { spent: -1, last: -1 } },
    { $limit: f.limit ?? 500 },
  ]);
  return rows.map((c) => ({ email: c._id.e ?? "", storeId: c._id.s, storeName: names.get(c._id.s) ?? "", name: c.name ?? "", phone: c.phone ?? "", city: c.city ?? "", orders: c.orders, spentPaise: c.spent, lastOrderAt: iso(c.last) }));
}
