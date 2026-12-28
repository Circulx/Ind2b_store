import mongoose, { Schema, type Model } from "mongoose";
import type { Discount, ImageRef, Order, Product, Role, Store, Theme } from "../../types";

/**
 * MongoDB collections. Ids are readable strings (st_…, pr_…, ord_…) so they can
 * appear in URLs and logs. Every store-owned document carries storeId and every
 * query filters on it (tenant isolation).
 */

const opts = { versionKey: false } as const;
// `mongoose.models.X ??` reuses the compiled model when Next.js hot-reloads this file.

/* ---------------------------------------------------------------- users */
export type UserDoc = {
  _id: string; email: string; name: string; phone: string; passwordHash: string; role: Role;
  /** Missing on accounts created before this field existed: treated as "active". */
  status?: "active" | "disabled";
  createdAt: Date; passwordChangedAt?: Date; lastLoginAt?: Date;
  /** Set when the address was confirmed with an emailed code (accounts created before email verification have none). */
  emailVerifiedAt?: Date;
};
const UserSchema = new Schema<UserDoc>({
  _id: { type: String, required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  name: { type: String, required: true },
  phone: { type: String, default: "" },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ["merchant", "admin", "superadmin"], required: true },
  status: { type: String, enum: ["active", "disabled"], default: "active" },
  createdAt: { type: Date, default: () => new Date() },
  passwordChangedAt: Date,
  lastLoginAt: Date,
  emailVerifiedAt: Date,
}, opts);
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ role: 1, createdAt: -1 });
export const UserModel = (mongoose.models.User as Model<UserDoc> | undefined) ?? mongoose.model<UserDoc>("User", UserSchema);

/* ---------------------------------------------------------------- stores */
const SettingsSchema = new Schema({
  email: String, phone: String, address: String, state: String, gstin: String,
  currency: { type: String, default: "INR" },
  pricesIncludeGst: { type: Boolean, default: true },
  shipping: { flatRatePaise: { type: Number, default: 0 }, freeAbovePaise: { type: Number, default: null } },
  payments: { razorpay: { type: Boolean, default: true }, cod: { type: Boolean, default: true }, upi: { type: Boolean, default: true } },
}, { _id: false });

export type StoreDoc = Omit<Store, "id" | "createdAt" | "draftTheme" | "customDomain" | "logo" | "launchedAt"> & {
  _id: string; createdAt: Date; draftTheme: Theme | null; customDomain: Store["customDomain"] | null; logo?: ImageRef | null; launchedAt?: Date | null;
};
const StoreSchema = new Schema<StoreDoc>({
  _id: { type: String, required: true },
  slug: { type: String, required: true },
  name: { type: String, required: true },
  ownerId: { type: String, required: true },
  category: { type: String, required: true },
  plan: { type: String, enum: ["starter", "grow", "pro"], default: "starter" },
  status: { type: String, enum: ["active", "setup", "suspended"], default: "setup" },
  launchedAt: { type: Date, default: null },
  templateId: { type: String, required: true },
  theme: { type: Schema.Types.Mixed, required: true },          // published theme: tokens + sections
  draftTheme: { type: Schema.Types.Mixed, default: null },       // page-builder draft
  customDomain: { type: new Schema({ host: String, status: { type: String, enum: ["pending", "verified"] } }, { _id: false }), default: null },
  installedApps: { type: [String], default: [] },
  pluginSettings: { type: Schema.Types.Mixed, default: {} },
  settings: { type: SettingsSchema, required: true },
  kyc: { type: String, enum: ["not_started", "pending", "verified", "rejected"], default: "not_started" },
  kycNote: String,
  kycDocs: { type: [new Schema({ fileId: String, kind: { type: String, enum: ["pan", "bank", "gst"] }, filename: String, contentType: String, size: Number, uploadedAt: String }, { _id: false })], default: [] },
  logo: { type: new Schema({ id: String, url: String, alt: String, width: Number, height: Number }, { _id: false }), default: null },
  createdAt: { type: Date, default: () => new Date() },
}, { ...opts, minimize: false });
StoreSchema.index({ slug: 1 }, { unique: true });
StoreSchema.index({ ownerId: 1 });
StoreSchema.index({ "customDomain.host": 1 }, { sparse: true });
export const StoreModel = (mongoose.models.Store as Model<StoreDoc> | undefined) ?? mongoose.model<StoreDoc>("Store", StoreSchema);

/* ---------------------------------------------------------------- catalog */
const VariantSchema = new Schema({
  id: { type: String, required: true }, title: String, sku: String,
  pricePaise: { type: Number, required: true }, compareAtPaise: Number, stock: { type: Number, default: 0 },
}, { _id: false });
export type ProductDoc = Omit<Product, "id" | "createdAt" | "collection"> & { _id: string; createdAt: Date; collectionHandle: string };
const ProductSchema = new Schema<ProductDoc>({
  _id: { type: String, required: true },
  storeId: { type: String, required: true },
  handle: { type: String, required: true },
  title: { type: String, required: true },
  description: { type: String, default: "" },
  status: { type: String, enum: ["active", "draft"], default: "active" },
  collectionHandle: { type: String, default: "all" },   // exposed as product.collection ("collection" is reserved in Mongoose)
  tags: { type: [String], default: [] },
  images: { type: [new Schema({ id: String, url: String, alt: String, width: Number, height: Number }, { _id: false })], default: [] },
  variants: { type: [VariantSchema], default: [] },
  gstRate: { type: Number, default: 5 },
  hsn: String,
  tiers: { type: [new Schema({ minQty: Number, pricePaise: Number }, { _id: false })], default: undefined },
  createdAt: { type: Date, default: () => new Date() },
}, opts);
ProductSchema.index({ storeId: 1, handle: 1 }, { unique: true });
ProductSchema.index({ storeId: 1, status: 1 });
export const ProductModel = (mongoose.models.Product as Model<ProductDoc> | undefined) ?? mongoose.model<ProductDoc>("Product", ProductSchema);

/* ---------------------------------------------------------------- commerce */
export type OrderDoc = Omit<Order, "id" | "createdAt"> & { _id: string; createdAt: Date };
const OrderSchema = new Schema<OrderDoc>({
  _id: { type: String, required: true },
  number: { type: Number, required: true },
  storeId: { type: String, required: true },
  customer: { name: String, email: String, phone: String, address: String, city: String, pincode: String, state: String },
  lines: [new Schema({ productId: String, variantId: String, title: String, variantTitle: String, qty: Number, unitPricePaise: Number, imageUrl: String }, { _id: false })],
  subtotalPaise: Number, shippingPaise: Number, discountPaise: Number, taxPaise: Number, totalPaise: Number,
  payment: { method: { type: String, enum: ["upi", "card", "netbanking", "cod"] }, status: { type: String, enum: ["paid", "pending", "cod", "refunded"] } },
  status: { type: String, enum: ["unfulfilled", "fulfilled", "delivered", "cancelled", "returned"], default: "unfulfilled" },
  discountCode: String,
  checkoutToken: String,
  customerId: String,
  addons: { type: [new Schema({ appId: String, label: String, pricePaise: Number, note: String }, { _id: false })], default: undefined },
  loyalty: { type: new Schema({ redeemedPoints: Number, discountPaise: Number, earnedPoints: Number }, { _id: false }), default: undefined },
  shipping: { type: new Schema({ courier: String, trackingId: String, trackingUrl: String, shippedAt: String }, { _id: false }), default: undefined },
  createdAt: { type: Date, default: () => new Date() },
}, opts);
OrderSchema.index({ storeId: 1, customerId: 1, createdAt: -1 }, { partialFilterExpression: { customerId: { $type: "string" } } });
OrderSchema.index({ storeId: 1, checkoutToken: 1 }, { unique: true, partialFilterExpression: { checkoutToken: { $type: "string" } } });
OrderSchema.index({ storeId: 1, createdAt: -1 });
OrderSchema.index({ storeId: 1, number: 1 }, { unique: true });
export const OrderModel = (mongoose.models.Order as Model<OrderDoc> | undefined) ?? mongoose.model<OrderDoc>("Order", OrderSchema);

export type DiscountDoc = Discount & { storeId: string };
const DiscountSchema = new Schema<DiscountDoc>({
  storeId: { type: String, required: true },
  code: { type: String, required: true },
  type: { type: String, enum: ["percent", "fixed"], required: true },
  value: { type: Number, required: true },
  minSubtotalPaise: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
  uses: { type: Number, default: 0 },
}, opts);
DiscountSchema.index({ storeId: 1, code: 1 }, { unique: true });
export const DiscountModel = (mongoose.models.Discount as Model<DiscountDoc> | undefined) ?? mongoose.model<DiscountDoc>("Discount", DiscountSchema);

/** Sequential order numbers per store (#1001, #1002…). */
type CounterDoc = { _id: string; seq: number };
export const CounterModel = (mongoose.models.Counter as Model<CounterDoc> | undefined) ?? mongoose.model<CounterDoc>("Counter", new Schema<CounterDoc>({ _id: String, seq: { type: Number, default: 0 } }, opts));

/* ---------------------------------------------------------------- platform */
/** Plugin review decisions (overrides the catalog's default status). */
type AppReviewDoc = { _id: string; status: string; note?: string; updatedAt: Date };
export const AppReviewModel = (mongoose.models.AppReview as Model<AppReviewDoc> | undefined) ?? mongoose.model<AppReviewDoc>("AppReview",
  new Schema<AppReviewDoc>({ _id: String, status: String, note: String, updatedAt: { type: Date, default: () => new Date() } }, opts));

export type AuditDoc = { at: Date; actorId: string; actorName: string; action: string; target: string; detail?: unknown };
const AuditLogSchema = new Schema<AuditDoc>({
  at: { type: Date, default: () => new Date() }, actorId: String, actorName: String, action: String, target: String, detail: Schema.Types.Mixed,
}, opts);
AuditLogSchema.index({ at: -1 });                  // the audit pages and CSV export always read newest first
AuditLogSchema.index({ actorId: 1, at: -1 });
AuditLogSchema.index({ target: 1, at: -1 });       // one store's timeline
export const AuditLogModel = (mongoose.models.AuditLog as Model<AuditDoc> | undefined) ?? mongoose.model<AuditDoc>("AuditLog", AuditLogSchema);

export type SubscriberDoc = { storeId: string; email: string; createdAt: Date };
const SubscriberSchema = new Schema<SubscriberDoc>({
  storeId: { type: String, required: true }, email: { type: String, required: true }, createdAt: { type: Date, default: () => new Date() },
}, opts);
SubscriberSchema.index({ storeId: 1, email: 1 }, { unique: true });
export const SubscriberModel = (mongoose.models.Subscriber as Model<SubscriberDoc> | undefined) ?? mongoose.model<SubscriberDoc>("Subscriber", SubscriberSchema);

export type QuoteRequestDoc = { _id: string; storeId: string; product: string; quantity: string; gstin?: string; phone: string; status: "new" | "contacted" | "won" | "lost"; createdAt: Date };
export const QuoteRequestModel = (mongoose.models.QuoteRequest as Model<QuoteRequestDoc> | undefined) ?? mongoose.model<QuoteRequestDoc>("QuoteRequest", new Schema<QuoteRequestDoc>({
  _id: { type: String, required: true }, storeId: { type: String, required: true, index: true }, product: String, quantity: String, gstin: String, phone: String,
  status: { type: String, enum: ["new", "contacted", "won", "lost"], default: "new" }, createdAt: { type: Date, default: () => new Date() },
}, opts));

/** Every published design of a store (newest 20 kept), so a merchant or super admin can go back to an earlier version. */
export type ThemeVersionDoc = { _id: string; storeId: string; version: number; theme: Theme; publishedAt: Date; byId: string; byName: string; note?: string };
const ThemeVersionSchema = new Schema<ThemeVersionDoc>({
  _id: { type: String, required: true }, storeId: { type: String, required: true }, version: { type: Number, required: true },
  theme: { type: Schema.Types.Mixed, required: true }, publishedAt: { type: Date, default: () => new Date() },
  byId: String, byName: String, note: String,
}, { ...opts, minimize: false });
ThemeVersionSchema.index({ storeId: 1, version: -1 }, { unique: true });
export const ThemeVersionModel = (mongoose.models.ThemeVersion as Model<ThemeVersionDoc> | undefined) ?? mongoose.model<ThemeVersionDoc>("ThemeVersion", ThemeVersionSchema);

/** Marks one-time jobs such as the demo seed. */
type MetaDoc = { _id: string; at: Date };
export const MetaModel = (mongoose.models.Meta as Model<MetaDoc> | undefined) ?? mongoose.model<MetaDoc>("Meta", new Schema<MetaDoc>({ _id: String, at: { type: Date, default: () => new Date() } }, opts));

/* ---------------------------------------------------------------- security */
/**
 * Server-side login sessions. Deleting a document signs that device out. Expired ones are removed by MongoDB (TTL index).
 *   kind "platform" — merchants and IND2B staff (documents created before `kind` existed are platform sessions)
 *   kind "customer" — a shopper signed in to one store (storeId set; userId is the customer id)
 */
export type SessionKind = "platform" | "customer";
export type SessionDoc = {
  _id: string; userId: string; role: Role | "customer"; kind?: SessionKind; storeId?: string;
  createdAt: Date; lastSeenAt: Date; expiresAt: Date; ip?: string; userAgent?: string;
};
const SessionSchema = new Schema<SessionDoc>({
  _id: { type: String, required: true }, userId: { type: String, required: true, index: true }, role: { type: String, required: true },
  kind: { type: String, enum: ["platform", "customer"], default: "platform" }, storeId: String,
  createdAt: { type: Date, default: () => new Date() }, lastSeenAt: { type: Date, default: () => new Date() },
  expiresAt: { type: Date, required: true }, ip: String, userAgent: String,
}, opts);
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const SessionModel = (mongoose.models.Session as Model<SessionDoc> | undefined) ?? mongoose.model<SessionDoc>("Session", SessionSchema);

/** Fixed-window request counters for rate limiting (shared by all app instances). */
export type RateLimitDoc = { _id: string; count: number; expiresAt: Date };
const RateLimitSchema = new Schema<RateLimitDoc>({ _id: String, count: { type: Number, default: 0 }, expiresAt: { type: Date, required: true } }, opts);
RateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RateLimitModel = (mongoose.models.RateLimit as Model<RateLimitDoc> | undefined) ?? mongoose.model<RateLimitDoc>("RateLimit", RateLimitSchema);

/* ---------------------------------------------------------------- shopper accounts */
/** A shopper's login on ONE store. The same email can have separate accounts on different stores. */
export type CustomerDoc = {
  _id: string; storeId: string; email: string; name: string; phone: string; passwordHash: string;
  status: "active" | "disabled"; createdAt: Date; lastLoginAt?: Date; passwordChangedAt?: Date; emailVerifiedAt?: Date;
};
const CustomerSchema = new Schema<CustomerDoc>({
  _id: { type: String, required: true },
  storeId: { type: String, required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  name: { type: String, required: true },
  phone: { type: String, default: "" },
  passwordHash: { type: String, required: true },
  status: { type: String, enum: ["active", "disabled"], default: "active" },
  createdAt: { type: Date, default: () => new Date() },
  lastLoginAt: Date,
  passwordChangedAt: Date,
  emailVerifiedAt: Date,
}, opts);
CustomerSchema.index({ storeId: 1, email: 1 }, { unique: true });
CustomerSchema.index({ createdAt: -1 });
export const CustomerModel = (mongoose.models.Customer as Model<CustomerDoc> | undefined) ?? mongoose.model<CustomerDoc>("Customer", CustomerSchema);

/* ---------------------------------------------------------------- email one-time codes */
/**
 * One active code per (purpose, scope, email): the _id is "<purpose>:<scope>:<email>", so asking
 * for a new code replaces the old one. Only an HMAC of the code is stored. `payload` holds a pending
 * sign-up (name, phone, bcrypt hash of the chosen password) until the email is verified.
 * Documents are removed by MongoDB one hour after the send window (TTL on purgeAt).
 */
export type OtpPurposeDoc = "signup" | "reset";
export type EmailOtpDoc = {
  _id: string; purpose: OtpPurposeDoc; scope: string; email: string;
  codeHash?: string | null; attempts: number; expiresAt: Date;
  sendCount: number; windowStart: Date; lastSentAt: Date; purgeAt: Date;
  payload?: Record<string, string> | null; createdAt: Date;
};
const EmailOtpSchema = new Schema<EmailOtpDoc>({
  _id: { type: String, required: true },
  purpose: { type: String, enum: ["signup", "reset"], required: true },
  scope: { type: String, required: true },
  email: { type: String, required: true },
  codeHash: { type: String, default: null },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  sendCount: { type: Number, default: 0 },
  windowStart: { type: Date, required: true },
  lastSentAt: { type: Date, required: true },
  purgeAt: { type: Date, required: true },
  payload: { type: Schema.Types.Mixed, default: null },
  createdAt: { type: Date, default: () => new Date() },
}, { ...opts, minimize: false });
EmailOtpSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });
export const EmailOtpModel = (mongoose.models.EmailOtp as Model<EmailOtpDoc> | undefined) ?? mongoose.model<EmailOtpDoc>("EmailOtp", EmailOtpSchema);

/* ---------------------------------------------------------------- media */
/** Every uploaded image. Pages only ever show URLs that exist here, for the right store. */
export type MediaDoc = {
  _id: string; storeId: string; ownerId: string; purpose: "product" | "logo" | "section"; provider: "cloudinary" | "mongodb" | "local";
  key: string; url: string; width: number; height: number; bytes: number; format: string; alt?: string; createdAt: Date;
};
const MediaSchema = new Schema<MediaDoc>({
  _id: { type: String, required: true }, storeId: { type: String, required: true }, ownerId: { type: String, required: true },
  purpose: { type: String, enum: ["product", "logo", "section"], required: true }, provider: { type: String, enum: ["cloudinary", "mongodb", "local"], required: true },
  key: { type: String, required: true }, url: { type: String, required: true }, width: Number, height: Number, bytes: Number, format: String, alt: String,
  createdAt: { type: Date, default: () => new Date() },
}, opts);
MediaSchema.index({ storeId: 1, createdAt: -1 });
MediaSchema.index({ url: 1 });
export const MediaModel = (mongoose.models.Media as Model<MediaDoc> | undefined) ?? mongoose.model<MediaDoc>("Media", MediaSchema);

/* ---------------------------------------------------------------- shopping carts */
/**
 * A shopper's cart on ONE store. The browser only keeps the random cart id in an httpOnly cookie;
 * items and the applied discount code live here. A signed-in shopper's cart carries customerId so it
 * follows them to other devices. Carts untouched for 30 days are removed by MongoDB (TTL on expiresAt).
 */
export type CartDoc = {
  _id: string; storeId: string; customerId?: string;
  items: { productId: string; variantId: string; qty: number }[];
  discountCode?: string | null; createdAt: Date; updatedAt: Date; expiresAt: Date;
  /** Email / phone typed at checkout, kept for the Abandoned Cart Recovery plugin. */
  contact?: { email?: string; phone?: string; name?: string } | null;
};
const CartSchema = new Schema<CartDoc>({
  _id: { type: String, required: true },
  storeId: { type: String, required: true },
  customerId: String,
  items: { type: [new Schema({ productId: String, variantId: String, qty: Number }, { _id: false })], default: [] },
  discountCode: { type: String, default: null },
  contact: { type: new Schema({ email: String, phone: String, name: String }, { _id: false }), default: undefined },
  createdAt: { type: Date, default: () => new Date() },
  updatedAt: { type: Date, default: () => new Date() },
  expiresAt: { type: Date, required: true },
}, opts);
CartSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
CartSchema.index({ storeId: 1, customerId: 1, updatedAt: -1 }, { partialFilterExpression: { customerId: { $type: "string" } } });
export const CartModel = (mongoose.models.Cart as Model<CartDoc> | undefined) ?? mongoose.model<CartDoc>("Cart", CartSchema);

/* ---------------------------------------------------------------- billing plans */
/** Subscription plans. Seeded from src/lib/db/catalog.ts on first use; super admins edit them in /superadmin/plans. */
export type PlanDoc = { _id: "starter" | "grow" | "pro"; name: string; pricePaise: number | null; transactionFeePct: number; features: string[]; order: number; updatedAt: Date };
export const PlanModel = (mongoose.models.Plan as Model<PlanDoc> | undefined) ?? mongoose.model<PlanDoc>("Plan", new Schema<PlanDoc>({
  _id: { type: String, enum: ["starter", "grow", "pro"], required: true },
  name: { type: String, required: true },
  pricePaise: { type: Number, default: null },
  transactionFeePct: { type: Number, required: true },
  features: { type: [String], default: [] },
  order: { type: Number, default: 0 },
  updatedAt: { type: Date, default: () => new Date() },
}, opts));

/* ---------------------------------------------------------------- store templates */
/**
 * Store templates (design tokens + default page sections). Seeded from src/lib/db/catalog.ts on first use
 * (only missing templates are added; saved edits are never overwritten). Every page reads them from here.
 * A store keeps its own copy of the theme, so editing a template never changes an existing store.
 */
export type TemplateDoc = {
  _id: string; name: string; tagline: string; bestFor: string[]; free: boolean;
  tokens: Record<string, unknown>; sections: unknown[]; order: number; active: boolean; createdAt: Date; updatedAt: Date;
};
export const TemplateModel = (mongoose.models.Template as Model<TemplateDoc> | undefined) ?? mongoose.model<TemplateDoc>("Template", new Schema<TemplateDoc>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  tagline: { type: String, default: "" },
  bestFor: { type: [String], default: [] },
  free: { type: Boolean, default: true },
  tokens: { type: Schema.Types.Mixed, required: true },
  sections: { type: [Schema.Types.Mixed], default: [] },
  order: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
  createdAt: { type: Date, default: () => new Date() },
  updatedAt: { type: Date, default: () => new Date() },
}, { ...opts, minimize: false }));

/* ---------------------------------------------------------------- plugin catalogue */
/**
 * Plugins (apps) with their listing status. Seeded from src/lib/db/catalog.ts on first use (earlier review
 * decisions in "appreviews" are carried over). Review decisions update `status` here; "appreviews"
 * keeps the latest decision note per plugin.
 */
export type AppDoc = {
  _id: string; name: string; developer: string; category: string; summary: string; description: string; pricing: string;
  rating: number; installs: number; builtIn: boolean; extensions: string[]; sections: string[];
  status: "published" | "in_review" | "rejected"; order: number; createdAt: Date; updatedAt: Date;
  kind?: "code" | "config"; pluginType?: string; defaults?: Record<string, string | number | boolean>; rev?: number;
  embed?: { scriptSrc?: string; inlineCode?: string };
};
export const AppModel = (mongoose.models.App as Model<AppDoc> | undefined) ?? mongoose.model<AppDoc>("App", new Schema<AppDoc>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  developer: { type: String, default: "" },
  category: { type: String, required: true },
  summary: { type: String, default: "" },
  description: { type: String, default: "" },
  pricing: { type: String, default: "" },
  rating: { type: Number, default: 0 },
  installs: { type: Number, default: 0 },
  builtIn: { type: Boolean, default: false },
  extensions: { type: [String], default: [] },
  sections: { type: [String], default: [] },
  kind: { type: String, enum: ["code", "config"], default: "code" },
  pluginType: String,
  rev: Number,
  defaults: { type: Schema.Types.Mixed, default: {} },
  embed: { type: new Schema({ scriptSrc: String, inlineCode: String }, { _id: false }), default: undefined },
  status: { type: String, enum: ["published", "in_review", "rejected"], default: "in_review" },
  order: { type: Number, default: 0 },
  createdAt: { type: Date, default: () => new Date() },
  updatedAt: { type: Date, default: () => new Date() },
}, opts));

/* ---------------------------------------------------------------- super admin privacy reveals */
/**
 * A time-limited permission for ONE super admin session to see ONE store's merchant data in plain form
 * in the super admin portal (products, prices, orders, customers, discount codes). Created only with a
 * written reason (also stored in the audit log). MongoDB deletes the document when it expires (TTL).
 */
export type PrivacyRevealDoc = { _id: string; sid: string; actorId: string; storeId: string; reason: string; createdAt: Date; expiresAt: Date };
const PrivacyRevealSchema = new Schema<PrivacyRevealDoc>({
  _id: { type: String, required: true },
  sid: { type: String, required: true },
  actorId: { type: String, required: true },
  storeId: { type: String, required: true },
  reason: { type: String, required: true },
  createdAt: { type: Date, default: () => new Date() },
  expiresAt: { type: Date, required: true },
}, opts);
PrivacyRevealSchema.index({ sid: 1, storeId: 1 });
PrivacyRevealSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const PrivacyRevealModel = (mongoose.models.PrivacyReveal as Model<PrivacyRevealDoc> | undefined) ?? mongoose.model<PrivacyRevealDoc>("PrivacyReveal", PrivacyRevealSchema);

/* ---------------------------------------------------------------- plugin data */
/** Product Reviews plugin: shopper reviews, moderated by the merchant. */
export type ReviewDoc = {
  _id: string; storeId: string; productId: string; rating: number; title: string; body: string; name: string; email: string;
  verified: boolean; status: "pending" | "approved" | "rejected"; createdAt: Date;
  /** The merchant's public answer, shown under the review on the storefront. */
  reply?: string; repliedAt?: Date;
};
const ReviewSchema = new Schema<ReviewDoc>({
  _id: { type: String, required: true },
  storeId: { type: String, required: true },
  productId: { type: String, required: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  title: { type: String, default: "" },
  body: { type: String, default: "" },
  name: { type: String, required: true },
  email: { type: String, default: "" },
  verified: { type: Boolean, default: false },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  reply: String,
  repliedAt: Date,
  createdAt: { type: Date, default: () => new Date() },
}, opts);
ReviewSchema.index({ storeId: 1, productId: 1, email: 1 });
ReviewSchema.index({ storeId: 1, productId: 1, status: 1, createdAt: -1 });
ReviewSchema.index({ storeId: 1, status: 1, createdAt: -1 });
export const ReviewModel = (mongoose.models.Review as Model<ReviewDoc> | undefined) ?? mongoose.model<ReviewDoc>("Review", ReviewSchema);

/** Loyalty Points plugin: one row per change to a shopper's balance (earned, redeemed, reversed). The balance is the sum. */
export type LoyaltyDoc = { _id: string; storeId: string; customerId: string; points: number; kind: "earn" | "redeem" | "reverse"; orderId: string; createdAt: Date };
const LoyaltySchema = new Schema<LoyaltyDoc>({
  _id: { type: String, required: true },
  storeId: { type: String, required: true },
  customerId: { type: String, required: true },
  points: { type: Number, required: true },
  kind: { type: String, enum: ["earn", "redeem", "reverse"], required: true },
  orderId: { type: String, required: true },
  createdAt: { type: Date, default: () => new Date() },
}, opts);
LoyaltySchema.index({ storeId: 1, customerId: 1, createdAt: -1 });
export const LoyaltyModel = (mongoose.models.Loyalty as Model<LoyaltyDoc> | undefined) ?? mongoose.model<LoyaltyDoc>("Loyalty", LoyaltySchema);

/* ---------------------------------------------------------------- plugin runtime */
/**
 * Background work a plugin asked for (send a cart reminder at 18:30, ask for a review in 3 days).
 * `_id` is a dedupe key such as "ac:<cartId>:1", so the same job is never queued twice. The runner
 * (src/lib/plugins/runtime.ts) claims due jobs atomically, so two servers never run the same job.
 * Finished jobs are removed by MongoDB 90 days after they were created (TTL on purgeAt).
 */
export type PluginJobStatus = "queued" | "running" | "done" | "skipped" | "failed" | "cancelled";
export type PluginJobDoc = {
  _id: string; storeId: string; appId: string; kind: string; runAt: Date; status: PluginJobStatus;
  attempts: number; payload: Record<string, unknown>; note?: string; lockedUntil?: Date | null;
  createdAt: Date; updatedAt: Date; purgeAt: Date;
};
const PluginJobSchema = new Schema<PluginJobDoc>({
  _id: { type: String, required: true },
  storeId: { type: String, required: true },
  appId: { type: String, required: true },
  kind: { type: String, required: true },
  runAt: { type: Date, required: true },
  status: { type: String, enum: ["queued", "running", "done", "skipped", "failed", "cancelled"], default: "queued" },
  attempts: { type: Number, default: 0 },
  payload: { type: Schema.Types.Mixed, default: {} },
  note: String,
  lockedUntil: { type: Date, default: null },
  createdAt: { type: Date, default: () => new Date() },
  updatedAt: { type: Date, default: () => new Date() },
  purgeAt: { type: Date, required: true },
}, { ...opts, minimize: false });
PluginJobSchema.index({ status: 1, runAt: 1 });
PluginJobSchema.index({ storeId: 1, appId: 1, status: 1, runAt: 1 });
PluginJobSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });
export const PluginJobModel = (mongoose.models.PluginJob as Model<PluginJobDoc> | undefined) ?? mongoose.model<PluginJobDoc>("PluginJob", PluginJobSchema);

/**
 * What a plugin did for the store ("Reminder 1 sent to a***@gmail.com", "Cart recovered: ₹1,240").
 * Shown on the plugin's Activity tab and summed for its Overview. Removed 180 days after it happened.
 * `ref` ties rows to a cart, order or review; `amountPaise` carries money for stats (recovered revenue).
 */
export type PluginActivityDoc = {
  _id: string; storeId: string; appId: string; type: string; text: string;
  ref?: string; email?: string; amountPaise?: number; createdAt: Date; purgeAt: Date;
};
const PluginActivitySchema = new Schema<PluginActivityDoc>({
  _id: { type: String, required: true },
  storeId: { type: String, required: true },
  appId: { type: String, required: true },
  type: { type: String, required: true },
  text: { type: String, default: "" },
  ref: String,
  email: String,
  amountPaise: Number,
  createdAt: { type: Date, default: () => new Date() },
  purgeAt: { type: Date, required: true },
}, opts);
PluginActivitySchema.index({ storeId: 1, appId: 1, createdAt: -1 });
PluginActivitySchema.index({ storeId: 1, appId: 1, type: 1, ref: 1 });
PluginActivitySchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });
export const PluginActivityModel = (mongoose.models.PluginActivity as Model<PluginActivityDoc> | undefined) ?? mongoose.model<PluginActivityDoc>("PluginActivity", PluginActivitySchema);
