"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  applyTemplate, createDiscount, getPlan, getTemplate, isDomainTaken, deleteDiscount, deleteProduct, getApp, getProduct, installApp, setQuoteRequestStatus,
  toggleDiscount, uninstallApp, updateOrderStatus, updateStore, upsertProduct, savePluginSettings, setOrderShipping, setReviewStatus,
  type OrderStatus, type Product,
} from "@/lib/services";
import { TRACKING_ID, safeLink, sanitizeSettings, schemaFor } from "@/lib/plugins/registry";
import { deleteUnusedMedia, resolveImages } from "@/lib/media";
import { requireStore } from "@/lib/portals/merchant";
<<<<<<< HEAD
import { auditOwner } from "@/lib/security/audit";
=======
>>>>>>> origin/main

/**
 * Every action re-checks the session and works only on the merchant's active
 * store (requireStore). Nothing trusts a storeId from the form.
 */

export type FormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> } | undefined;
const rupeesToPaise = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "").replace(/[,₹\s]/g, "")) * 100);

/* ------------------------------------------------------------------ orders */
const NEXT_STATUS: Record<string, OrderStatus[]> = {
  unfulfilled: ["fulfilled", "cancelled"], fulfilled: ["delivered", "returned"], delivered: ["returned"], cancelled: [], returned: [],
};

export async function setOrderStatus(orderId: string, current: OrderStatus, next: OrderStatus) {
<<<<<<< HEAD
  const { session, store } = await requireStore();
  if (!NEXT_STATUS[current]?.includes(next)) throw new Error("invalid_transition");
  try {
    await updateOrderStatus(store.id, orderId, current, next);
    await auditOwner(session, "order_status", store.id, { orderId, from: current, to: next });
=======
  const { store } = await requireStore();
  if (!NEXT_STATUS[current]?.includes(next)) throw new Error("invalid_transition");
  try {
    await updateOrderStatus(store.id, orderId, current, next);
>>>>>>> origin/main
  } catch (e) {
    if (!(e instanceof Error && e.message === "status_changed")) throw e;   // someone else already changed it; just refresh
  }
  revalidatePath("/dashboard/orders");
  revalidatePath(`/dashboard/orders/${orderId}`);
}

/* ------------------------------------------------------------------ products */
const variantSchema = z.object({
  id: z.string().regex(/^v_[A-Za-z0-9_-]{1,40}$/).optional().catch(undefined),
  title: z.string().trim().min(1, "Variant name is required").max(60),
  sku: z.string().trim().max(40),
  price: z.number().int().positive("Enter a price above ₹0").max(10_000_000_00, "Price is too high"),
  compareAt: z.number().int().nonnegative().max(10_000_000_00).optional(),
  stock: z.number().int().min(0, "Stock cannot be negative").max(1_000_000, "Stock is too high"),
});
const productSchema = z.object({
  title: z.string().trim().min(2, "Enter a product title").max(120),
  description: z.string().trim().max(5000),
  status: z.enum(["active", "draft"]),
  collection: z.string().trim().min(1, "Enter a collection").max(40).transform((s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")),
  gstRate: z.coerce.number().refine((n) => [0, 5, 12, 18, 28].includes(n), "Choose a GST rate"),
  hsn: z.string().trim().regex(/^(\d{4}|\d{6}|\d{8})?$/, "HSN is 4, 6 or 8 digits").optional(),
});

export async function saveProduct(productId: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  const parsed = productSchema.safeParse({
    title: fd.get("title"), description: fd.get("description") ?? "", status: fd.get("status"),
    collection: fd.get("collection"), gstRate: fd.get("gstRate"), hsn: fd.get("hsn") || undefined,
  });
  if (!parsed.success) return { error: "Please fix the highlighted fields.", fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };

  // Variants arrive as parallel arrays: v_title[], v_sku[], v_price[], ...
  const titles = fd.getAll("v_title").slice(0, 100);
  const variants = [];
  for (let i = 0; i < titles.length; i++) {
    const compare = rupeesToPaise(fd.getAll("v_compare")[i] ?? null);
    const v = variantSchema.safeParse({
      id: String(fd.getAll("v_id")[i] ?? "") || undefined, title: titles[i], sku: fd.getAll("v_sku")[i] ?? "",
      price: rupeesToPaise(fd.getAll("v_price")[i] ?? null), compareAt: compare > 0 ? compare : undefined,
      stock: Number(fd.getAll("v_stock")[i] ?? 0),
    });
    if (!v.success) return { error: `Variant ${i + 1}: ${v.error.issues[0]?.message}` };
    variants.push(v.data);
  }
  if (variants.length === 0) return { error: "Add at least one variant." };

  const existing = productId ? await getProduct(store.id, productId) : undefined;
  if (productId && !existing) return { error: "Product not found." };

  // B2B tiers only when the wholesale plugin is installed.
  let tiers: Product["tiers"];
  if (store.installedApps.includes("b2b-wholesale")) {
    const qs = fd.getAll("t_qty"), ps = fd.getAll("t_price");
    tiers = qs.map((q, i) => ({ minQty: Number(q), pricePaise: rupeesToPaise(ps[i] ?? null) }))
      .filter((t) => t.minQty > 1 && t.pricePaise > 0).sort((a, b) => a.minQty - b.minQty);
  } else tiers = existing?.tiers;

  // Images: only ids of this store's uploads are accepted; URLs come from the database.
  const images = await resolveImages(store.id, fd.getAll("img_id").map(String), fd.getAll("img_alt").map(String));

  const saved = await upsertProduct(store.id, {
    id: existing?.id, ...parsed.data, hsn: parsed.data.hsn || undefined, tags: existing?.tags ?? [], images, tiers,
    variants: variants.map((v, i) => ({
      id: v.id ?? `v_${Date.now().toString(36)}_${i}`, title: v.title, sku: v.sku || `SKU-${i + 1}`,
      pricePaise: v.price, compareAtPaise: v.compareAt, stock: v.stock,
    })),
  });
  // Delete image files this product no longer uses (unless used elsewhere in the store).
  const removed = (existing?.images ?? []).map((i) => i.id).filter((id) => !images.some((x) => x.id === id));
  if (removed.length) await deleteUnusedMedia(store.id, removed);
<<<<<<< HEAD
  if (existing) await auditOwner(session, "product_edited", store.id, { productId: saved.id });
=======
>>>>>>> origin/main
  revalidatePath("/dashboard/products");
  revalidatePath(`/dashboard/products/${saved.id}`);
  redirect(`/dashboard/products/${saved.id}?saved=1`);
}

export async function deleteProductAction(productId: string) {
<<<<<<< HEAD
  const { session, store } = await requireStore();
  const imageIds = await deleteProduct(store.id, productId);
  if (imageIds.length) await deleteUnusedMedia(store.id, imageIds);
  await auditOwner(session, "product_deleted", store.id, { productId });
=======
  const { store } = await requireStore();
  const imageIds = await deleteProduct(store.id, productId);
  if (imageIds.length) await deleteUnusedMedia(store.id, imageIds);
>>>>>>> origin/main
  revalidatePath("/dashboard/products");
  redirect("/dashboard/products?deleted=1");
}

export async function setProductStatus(productId: string, status: "active" | "draft") {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  const p = await getProduct(store.id, productId);
  if (!p) throw new Error("not_found");
  const { id, storeId: _s, createdAt: _c, handle: _h, ...rest } = p;
  await upsertProduct(store.id, { ...rest, id, status });
<<<<<<< HEAD
  await auditOwner(session, "product_status", store.id, { productId, to: status });
=======
>>>>>>> origin/main
  revalidatePath("/dashboard/products");
}

/* ------------------------------------------------------------------ discounts */
const discountSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "3–20 letters or digits, no spaces"),
  type: z.enum(["percent", "fixed"]),
  value: z.coerce.number().positive("Enter a value"),
  min: z.coerce.number().min(0),
});
export async function createDiscountAction(_prev: FormState, fd: FormData): Promise<FormState> {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  const parsed = discountSchema.safeParse({ code: fd.get("code"), type: fd.get("type"), value: fd.get("value"), min: fd.get("min") || 0 });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { code, type, value, min } = parsed.data;
  if (type === "percent" && value > 90) return { error: "Percentage discounts can be at most 90%." };
  try {
    await createDiscount(store.id, { code, type, value: type === "percent" ? Math.round(value) : Math.round(value * 100), minSubtotalPaise: Math.round(min * 100), active: true });
  } catch (e) {
    if (e instanceof Error && e.message === "code_exists") return { error: `The code ${code} already exists.` };
    throw e;
  }
<<<<<<< HEAD
  await auditOwner(session, "discount_created", store.id);
=======
>>>>>>> origin/main
  revalidatePath("/dashboard/discounts");
  return { ok: true };
}
export async function deleteDiscountAction(code: string) {
<<<<<<< HEAD
  const { session, store } = await requireStore();
  await deleteDiscount(store.id, code);
  await auditOwner(session, "discount_deleted", store.id);
  revalidatePath("/dashboard/discounts");
}
export async function toggleDiscountAction(code: string) {
  const { session, store } = await requireStore();
  await toggleDiscount(store.id, code);
  await auditOwner(session, "discount_switched", store.id);
=======
  const { store } = await requireStore();
  await deleteDiscount(store.id, code);
  revalidatePath("/dashboard/discounts");
}
export async function toggleDiscountAction(code: string) {
  const { store } = await requireStore();
  await toggleDiscount(store.id, code);
>>>>>>> origin/main
  revalidatePath("/dashboard/discounts");
}

/* ------------------------------------------------------------------ plugins (apps) */
const PLAN_RANK = { starter: 0, grow: 1, pro: 2 } as const;
export async function installAppAction(appId: string) {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  const app = await getApp(appId);
  if (!app || app.status !== "published") throw new Error("unknown_app");
  if (appId === "b2b-wholesale" && PLAN_RANK[store.plan] < PLAN_RANK.grow) redirect("/dashboard/apps?error=plan");
  await installApp(store.id, appId);
<<<<<<< HEAD
  await auditOwner(session, "plugin_installed", store.id, { appId });
=======
>>>>>>> origin/main
  revalidatePath("/dashboard/apps");
  revalidatePath("/dashboard/editor");
  revalidatePath("/", "layout");                // the storefront shows the plugin straight away
  // Plugins with settings open their settings page right after install.
  if (schemaFor(app).fields.length) redirect(`/dashboard/apps/${appId}?installed=1`);
}
export async function uninstallAppAction(appId: string) {
<<<<<<< HEAD
  const { session, store } = await requireStore();
  if (appId === "razorpay" && !store.installedApps.includes("cod")) redirect("/dashboard/apps?error=payments");
  await uninstallApp(store.id, appId);
  await auditOwner(session, "plugin_removed", store.id, { appId });
=======
  const { store } = await requireStore();
  if (appId === "razorpay" && !store.installedApps.includes("cod")) redirect("/dashboard/apps?error=payments");
  await uninstallApp(store.id, appId);
>>>>>>> origin/main
  revalidatePath("/dashboard/apps");
  revalidatePath("/dashboard/editor");
  revalidatePath("/", "layout");
}

/* ------------------------------------------------------------------ plugin settings */
/** Saves the merchant's values for one installed plugin. Only fields in the plugin's schema are kept; links and IDs are validated. */
export async function savePluginSettingsAction(appId: string, _prev: FormState, fd: FormData): Promise<FormState> {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  const app = await getApp(appId);
  if (!app || !store.installedApps.includes(appId)) return { error: "Install this plugin first." };
  const fields = schemaFor(app).fields;
  const values = sanitizeSettings(fields, Object.fromEntries(fd.entries()));
  const fe: Record<string, string> = {};
  const has = (k: string) => fields.some((f) => f.key === k);
  if (has("trackingId") && values.trackingId && !TRACKING_ID.test(String(values.trackingId))) fe.trackingId = "Use 3–40 letters, numbers, dashes or underscores.";
  if (has("trackingId") && app.pluginType === "tracking-embed" && !values.trackingId) fe.trackingId = "Enter your tracking ID.";
  if (has("linkUrl") && values.linkUrl && !safeLink(values.linkUrl)) fe.linkUrl = "Use a page on your store (starting with /) or a full https:// link.";
  if (has("ogImage") && values.ogImage && !/^https:\/\/[^\s]+$/i.test(String(values.ogImage))) fe.ogImage = "Use a full https:// image address.";
  if (has("gstin") && values.gstin) {
    values.gstin = String(values.gstin).toUpperCase();
    if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(values.gstin))) fe.gstin = "Enter a valid 15-character GSTIN.";
  }
  if (has("trackingUrl") && values.trackingUrl && !(/^https:\/\/[^\s]+$/i.test(String(values.trackingUrl)) && String(values.trackingUrl).includes("{{id}}"))) fe.trackingUrl = "Use an https:// link with {{id}} where the tracking number goes.";
  if (has("offerCode") && values.offerCode) values.offerCode = String(values.offerCode).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (Object.keys(fe).length) return { error: "Please fix the highlighted fields.", fieldErrors: fe };
  await savePluginSettings(store.id, appId, values);
<<<<<<< HEAD
  await auditOwner(session, "plugin_settings", store.id, { appId });
=======
>>>>>>> origin/main
  revalidatePath(`/dashboard/apps/${appId}`);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Product Reviews: approve, reject or delete a review. */
export async function reviewAction(id: string, status: "approved" | "rejected" | "pending" | "delete") {
<<<<<<< HEAD
  const { session, store } = await requireStore();
  if (!store.installedApps.includes("product-reviews")) throw new Error("not_installed");
  try { await setReviewStatus(store.id, id, status); } catch (e) { if (!(e instanceof Error && e.message === "not_found")) throw e; }
  await auditOwner(session, "review_moderated", store.id, { to: status });
=======
  const { store } = await requireStore();
  if (!store.installedApps.includes("product-reviews")) throw new Error("not_installed");
  try { await setReviewStatus(store.id, id, status); } catch (e) { if (!(e instanceof Error && e.message === "not_found")) throw e; }
>>>>>>> origin/main
  revalidatePath("/dashboard/reviews");
  revalidatePath("/", "layout");
}

/** Shiprocket plugin: courier and tracking number for an order. */
export async function saveShippingAction(orderId: string, _prev: FormState, fd: FormData): Promise<FormState> {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  if (!store.installedApps.includes("shiprocket")) return { error: "Install the Shiprocket plugin first." };
  const courier = String(fd.get("courier") ?? "").trim().slice(0, 40);
  const trackingId = String(fd.get("trackingId") ?? "").trim().slice(0, 60);
  if (!courier) return { error: "Enter the courier name.", fieldErrors: { courier: "Required" } };
  if (!/^[A-Za-z0-9._\/-]{3,60}$/.test(trackingId)) return { error: "Enter the tracking number (letters and numbers).", fieldErrors: { trackingId: "Use letters, numbers, dash or slash" } };
  const tpl = String(app_trackingTemplate(store) ?? "");
  const trackingUrl = tpl.includes("{{id}}") ? tpl.replace("{{id}}", encodeURIComponent(trackingId)) : undefined;
  try { await setOrderShipping(store.id, orderId, { courier, trackingId, trackingUrl }); } catch { return { error: "Order not found." }; }
<<<<<<< HEAD
  await auditOwner(session, "order_shipped", store.id, { orderId });
=======
>>>>>>> origin/main
  revalidatePath(`/dashboard/orders/${orderId}`);
  return { ok: true };
}
const app_trackingTemplate = (store: { pluginSettings?: Record<string, Record<string, string | number | boolean>> }) =>
  String(store.pluginSettings?.shiprocket?.trackingUrl ?? "https://shiprocket.co/tracking/{{id}}");

/* ------------------------------------------------------------------ online store */
export async function applyTemplateAction(templateId: string) {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  const t = await getTemplate(String(templateId));                 // templates are stored in MongoDB
  if (!t) throw new Error("unknown_template");
  if (!t.free && store.plan !== "pro") redirect("/dashboard/online-store?error=premium");
  await applyTemplate(store.id, templateId);
<<<<<<< HEAD
  await auditOwner(session, "template_applied", store.id, { templateId });
=======
>>>>>>> origin/main
  redirect("/dashboard/editor?applied=1");
}

const domainSchema = z.string().trim().toLowerCase().regex(/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/, "Enter a domain like www.yourbrand.in");
export async function connectDomain(_prev: FormState, fd: FormData): Promise<FormState> {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  if (store.plan === "starter") return { error: "Custom domains need the Grow or Pro plan." };
  const parsed = domainSchema.safeParse(fd.get("host"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (parsed.data.endsWith(".ind2b.com") || parsed.data === "ind2b.com") return { error: "Use your own domain, not an ind2b.com address." };
  if (await isDomainTaken(parsed.data, store.id)) return { error: "This domain is already connected to another store." };
  // Saved as pending. A DNS check job (CNAME → stores.ind2b.com) plus TLS issuance marks it verified.
  await updateStore(store.id, { customDomain: { host: parsed.data, status: "pending" } });
<<<<<<< HEAD
  await auditOwner(session, "domain_connected", store.id, { host: parsed.data });
=======
>>>>>>> origin/main
  revalidatePath("/dashboard/online-store");
  return { ok: true };
}
export async function removeDomain() {
<<<<<<< HEAD
  const { session, store } = await requireStore();
  await updateStore(store.id, { customDomain: undefined });
  await auditOwner(session, "domain_removed", store.id);
=======
  const { store } = await requireStore();
  await updateStore(store.id, { customDomain: undefined });
>>>>>>> origin/main
  revalidatePath("/dashboard/online-store");
}

/* ------------------------------------------------------------------ settings */
const settingsSchema = z.object({
  name: z.string().trim().min(2, "Enter your store name").max(60),
  email: z.email("Enter a valid email"),
  phone: z.string().trim().regex(/^(\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/, "Enter a 10-digit Indian mobile number").or(z.literal("")),
  address: z.string().trim().max(300),
  state: z.string().trim().min(2),
  gstin: z.string().trim().toUpperCase().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, "GSTIN format looks wrong"),
  pricesIncludeGst: z.boolean(),
  flatRate: z.coerce.number().min(0).max(100_000),
  freeAbove: z.coerce.number().min(0).max(10_000_000).optional(),
});
export async function saveSettings(_prev: FormState, fd: FormData): Promise<FormState> {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  const parsed = settingsSchema.safeParse({
    name: fd.get("name"), email: fd.get("email"), phone: fd.get("phone") ?? "", address: fd.get("address") ?? "", state: fd.get("state"),
    gstin: fd.get("gstin") ?? "", pricesIncludeGst: fd.get("pricesIncludeGst") === "on", flatRate: fd.get("flatRate") || 0,
    freeAbove: fd.get("freeAbove") ? fd.get("freeAbove") : undefined,
  });
  if (!parsed.success) return { error: "Please fix the highlighted fields.", fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const d = parsed.data;
  await updateStore(store.id, {
    name: d.name,
    settings: {
      email: d.email, phone: d.phone, address: d.address, state: d.state, gstin: d.gstin || undefined, pricesIncludeGst: d.pricesIncludeGst,
      shipping: { flatRatePaise: Math.round(d.flatRate * 100), freeAbovePaise: d.freeAbove !== undefined ? Math.round(d.freeAbove * 100) : null },
    },
  });
<<<<<<< HEAD
  await auditOwner(session, "settings_saved", store.id);
=======
>>>>>>> origin/main
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/settings?saved=1");
}

export async function changePlan(planId: string) {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  const plan = await getPlan(String(planId));                       // plans are stored in MongoDB
  if (!plan) throw new Error("unknown_plan");
  // Plan changes apply immediately here. Connect Razorpay Subscriptions to charge before switching.
  await updateStore(store.id, { plan: plan.id });
  if (plan.id === "starter" && store.customDomain) await updateStore(store.id, { customDomain: undefined });
<<<<<<< HEAD
  if (store.plan !== plan.id) await auditOwner(session, "plan_changed", store.id, { from: store.plan, to: plan.id });
=======
>>>>>>> origin/main
  revalidatePath("/dashboard", "layout");
}

/** Sends KYC for review once all three documents are uploaded. The IND2B team reviews it in /admin/kyc. */
export async function submitKyc(): Promise<void> {
<<<<<<< HEAD
  const { session, store } = await requireStore();
  const kinds = new Set((store.kycDocs ?? []).map((d) => d.kind));
  if (!["pan", "bank", "gst"].every((k) => kinds.has(k as "pan"))) redirect("/dashboard/settings?kyc=missing#kyc");
  if (store.kyc === "not_started" || store.kyc === "rejected") {
    await updateStore(store.id, { kyc: "pending", kycNote: "" });
    await auditOwner(session, "kyc_submitted", store.id);
  }
=======
  const { store } = await requireStore();
  const kinds = new Set((store.kycDocs ?? []).map((d) => d.kind));
  if (!["pan", "bank", "gst"].every((k) => kinds.has(k as "pan"))) redirect("/dashboard/settings?kyc=missing#kyc");
  if (store.kyc === "not_started" || store.kyc === "rejected") await updateStore(store.id, { kyc: "pending", kycNote: "" });
>>>>>>> origin/main
  revalidatePath("/dashboard", "layout");
}

/* ------------------------------------------------------------------ logo */
export async function setLogo(mediaId: string | null) {
<<<<<<< HEAD
  const { session, store } = await requireStore();
=======
  const { store } = await requireStore();
>>>>>>> origin/main
  const previous = store.logo?.id;
  if (mediaId) {
    const [img] = await resolveImages(store.id, [mediaId]);
    if (!img) throw new Error("unknown_image");
    await updateStore(store.id, { logo: img });
  } else {
    await updateStore(store.id, { logo: undefined });
  }
  if (previous && previous !== mediaId) await deleteUnusedMedia(store.id, [previous]);
<<<<<<< HEAD
  await auditOwner(session, "logo_changed", store.id);
=======
>>>>>>> origin/main
  revalidatePath("/dashboard", "layout");
}

/* ------------------------------------------------------------------ B2B quote requests */
export async function setQuoteStatus(id: string, status: "new" | "contacted" | "won" | "lost") {
<<<<<<< HEAD
  const { session, store } = await requireStore();
  if (!["new", "contacted", "won", "lost"].includes(status)) throw new Error("invalid_status");
  await setQuoteRequestStatus(store.id, id, status);
  await auditOwner(session, "quote_status", store.id, { to: status });
=======
  const { store } = await requireStore();
  if (!["new", "contacted", "won", "lost"].includes(status)) throw new Error("invalid_status");
  await setQuoteRequestStatus(store.id, id, status);
>>>>>>> origin/main
  revalidatePath("/dashboard/quotes");
}
