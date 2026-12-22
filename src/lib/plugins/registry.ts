import type { AppCategory, AppDef, ExtensionPoint, PluginSettings, PluginType, PluginValue } from "../types";

/**
 * Plugin settings schemas. Pure data (no server code) so the super admin form, the merchant settings
 * form and the storefront all use the same definitions.
 *
 * - Config plugins ("config" kind) have a fixed field set per `pluginType`. The super admin picks the
 *   type and fills the preset values; each merchant can override them for their own store.
 * - Code plugins ("code" kind, keyed by plugin id) have their own field set below.
 * Effective settings = type defaults < plugin presets (AppDef.defaults) < the merchant's saved values.
 */
export type PluginField = {
  key: string; label: string; kind: "text" | "textarea" | "number" | "toggle" | "select";
  hint?: string; placeholder?: string; maxLength?: number; min?: number; max?: number; step?: number;
  options?: { value: string; label: string }[];
  /** Only the super admin edits this field (merchants never see it). */
  adminOnly?: boolean;
};
export type PluginSchema = { fields: PluginField[]; defaults: PluginSettings };

export const TRACKING_ID = /^[A-Za-z0-9_-]{3,40}$/;

export const PLUGIN_TYPES: Record<PluginType, PluginSchema & { label: string; summary: string; category: AppCategory; extensions: ExtensionPoint[] }> = {
  "storefront-banner": {
    label: "Storefront banner", category: "marketing", extensions: ["storefront-embed"],
    summary: "A message bar at the top or bottom of every page, or a pop-up. Good for offers, shipping notices and festival sales.",
    fields: [
      { key: "message", label: "Message", kind: "text", maxLength: 160, placeholder: "Free delivery above ₹999" },
      { key: "linkLabel", label: "Button label", kind: "text", maxLength: 30, placeholder: "Shop now" },
      { key: "linkUrl", label: "Button link", kind: "text", maxLength: 300, placeholder: "/collections/all", hint: "A page on your store (starts with /) or a full https:// address." },
      { key: "position", label: "Where it shows", kind: "select", options: [{ value: "top", label: "Top bar" }, { value: "bottom", label: "Bottom bar" }, { value: "popup", label: "Pop-up (once per visit)" }] },
      { key: "tone", label: "Colour", kind: "select", options: [{ value: "primary", label: "Brand colour" }, { value: "accent", label: "Accent colour" }, { value: "dark", label: "Dark" }] },
    ],
    defaults: { message: "Free delivery on orders above ₹999", linkLabel: "Shop now", linkUrl: "/collections/all", position: "top", tone: "primary" },
  },
  "checkout-addon": {
    label: "Checkout add-on", category: "sales", extensions: ["checkout-payment"],
    summary: "An optional paid extra at checkout, such as gift wrap, express packing or insurance. Added to the order total.",
    fields: [
      { key: "label", label: "Add-on name", kind: "text", maxLength: 60, placeholder: "Gift wrap" },
      { key: "description", label: "Description", kind: "text", maxLength: 160, placeholder: "Premium wrapping with a ribbon" },
      { key: "priceRupees", label: "Price (₹)", kind: "number", min: 0, max: 100000, step: 1 },
      { key: "collectNote", label: "Ask the shopper for a note", kind: "toggle", hint: "For example a gift message printed on a card." },
      { key: "noteLabel", label: "Note field label", kind: "text", maxLength: 60, placeholder: "Gift message" },
    ],
    defaults: { label: "Add-on", description: "", priceRupees: 49, collectNote: false, noteLabel: "Note" },
  },
  "product-tab": {
    label: "Product page info", category: "sales", extensions: ["storefront-embed"],
    summary: "An information panel on every product page: size guide, shipping and returns, care instructions, warranty.",
    fields: [
      { key: "title", label: "Panel title", kind: "text", maxLength: 60, placeholder: "Shipping & returns" },
      { key: "content", label: "Content", kind: "textarea", maxLength: 3000, hint: "Plain text. A blank line starts a new paragraph." },
      { key: "openByDefault", label: "Open by default", kind: "toggle" },
    ],
    defaults: { title: "Information", content: "", openByDefault: false },
  },
  "tracking-embed": {
    label: "Tracking / analytics embed", category: "marketing", extensions: ["storefront-embed"],
    summary: "Adds an analytics or ad-pixel script (Google Analytics, Meta Pixel…) to the storefront. The merchant only enters their own ID.",
    fields: [
      { key: "trackingId", label: "Your tracking ID", kind: "text", maxLength: 40, placeholder: "G-XXXXXXXXXX", hint: "Letters, numbers, dash and underscore only." },
    ],
    defaults: { trackingId: "" },
  },
};
export const PLUGIN_TYPE_IDS = Object.keys(PLUGIN_TYPES) as PluginType[];

const RUPEES = (key: string, label: string, hint?: string): PluginField => ({ key, label, kind: "number", min: 0, max: 100000, step: 0.01, hint });

/** Settings for plugins whose behaviour is built into the platform (keyed by plugin id). */
export const CODE_PLUGIN_SCHEMAS: Record<string, PluginSchema> = {
  "product-reviews": {
    fields: [
      { key: "autoApprove", label: "Publish reviews without checking them first", kind: "toggle", hint: "Off: every review waits in Dashboard → Reviews until you approve it." },
      { key: "verifiedOnly", label: "Only customers who bought the product can review", kind: "toggle", hint: "Checked against the email on their past orders." },
      { key: "requestEmails", label: "Email shoppers asking for a review", kind: "toggle", hint: "Sent automatically after you mark an order Delivered. Products they already reviewed are left out." },
      { key: "requestDelayDays", label: "Ask for a review after (days from delivery)", kind: "number", min: 0, max: 60, step: 1 },
      { key: "reminderDays", label: "Send one reminder after (days, 0 = no reminder)", kind: "number", min: 0, max: 60, step: 1, hint: "Only if they have not reviewed yet." },
      { key: "requestSubject", label: "Review request email subject", kind: "text", maxLength: 120, hint: "Use {{name}}, {{store}} and {{order}}." },
    ],
    defaults: { autoApprove: false, verifiedOnly: false, requestEmails: true, requestDelayDays: 3, reminderDays: 7, requestSubject: "How was your order from {{store}}?" },
  },
  "gst-invoice": {
    fields: [
      { key: "legalName", label: "Legal / trade name", kind: "text", maxLength: 100, hint: "Printed as the seller on invoices. Leave empty to use the store name." },
      { key: "gstin", label: "GSTIN", kind: "text", maxLength: 15, placeholder: "27ABCDE1234F1Z5" },
      { key: "invoicePrefix", label: "Invoice number prefix", kind: "text", maxLength: 10, placeholder: "INV-" },
      { key: "footerNote", label: "Footer note", kind: "textarea", maxLength: 400, placeholder: "Thank you for your business." },
      { key: "customerDownload", label: "Let shoppers download their invoice", kind: "toggle", hint: "Adds a link on the order page." },
    ],
    defaults: { legalName: "", gstin: "", invoicePrefix: "INV-", footerNote: "This is a computer generated invoice.", customerDownload: true },
  },
  "abandoned-cart": {
    fields: [
      { key: "waitMinutes", label: "Count a cart as abandoned after (minutes)", kind: "number", min: 10, max: 10080, step: 5 },
      { key: "offerCode", label: "Discount code to offer (optional)", kind: "text", maxLength: 30, hint: "Create it first in Discounts." },
      { key: "autoEmail", label: "Email reminders automatically", kind: "toggle", hint: "The first email goes out once the cart counts as abandoned. Reminders stop as soon as the shopper orders or opts out." },
      { key: "reminders", label: "Number of reminder emails", kind: "number", min: 1, max: 3, step: 1 },
      { key: "repeatHours", label: "Hours between reminders", kind: "number", min: 1, max: 168, step: 1 },
      { key: "offerLastOnly", label: "Show the discount code only in the last reminder", kind: "toggle", hint: "Shoppers who come back on their own do not need a discount." },
      { key: "emailSubject", label: "Reminder email subject", kind: "text", maxLength: 120, hint: "Use {{name}} and {{store}}." },
      { key: "emailMessage", label: "Reminder email text", kind: "textarea", maxLength: 600, hint: "Use {{name}}, {{items}} and {{store}}. The email adds the item list, the discount code and a button back to the cart." },
      { key: "message", label: "WhatsApp / manual message", kind: "textarea", maxLength: 600, hint: "Use {{name}}, {{items}}, {{link}} and {{offer}}. Sent by you through the email or WhatsApp buttons on Abandoned carts." },
    ],
    defaults: {
      waitMinutes: 60, offerCode: "", autoEmail: true, reminders: 2, repeatHours: 24, offerLastOnly: true,
      emailSubject: "{{name}}, your cart at {{store}} is waiting",
      emailMessage: "Hi {{name}}, you left {{items}} in your cart at {{store}}. We saved it for you, so you can finish your order in a few taps.",
      message: "Hi {{name}}, you left {{items}} in your cart. Your cart is saved: {{link}} {{offer}}",
    },
  },
  "loyalty-points": {
    fields: [
      { key: "earnPer100", label: "Points earned per ₹100 spent", kind: "number", min: 0, max: 1000, step: 0.5 },
      RUPEES("pointValueRupees", "Value of one point (₹)", "What a point is worth when redeemed. 0.50 means 100 points = ₹50."),
      { key: "minRedeem", label: "Minimum points to redeem", kind: "number", min: 0, max: 100000, step: 1 },
      { key: "maxRedeemPct", label: "Maximum share of an order payable with points (%)", kind: "number", min: 1, max: 100, step: 1 },
    ],
    defaults: { earnPer100: 5, pointValueRupees: 0.5, minRedeem: 100, maxRedeemPct: 50 },
  },
  "seo-booster": {
    fields: [
      { key: "titleSuffix", label: "Page title ending", kind: "text", maxLength: 60, placeholder: "| My Store", hint: "Added after every page title." },
      { key: "defaultDescription", label: "Default description", kind: "textarea", maxLength: 300, hint: "Shown by Google for pages that have no description of their own." },
      { key: "ogImage", label: "Share image URL", kind: "text", maxLength: 300, hint: "Picture used when your links are shared on WhatsApp, Facebook, etc." },
      { key: "twitterHandle", label: "X / Twitter handle", kind: "text", maxLength: 30, placeholder: "@mystore" },
      { key: "hideFromSearch", label: "Ask search engines not to list this store", kind: "toggle", hint: "Use while you are still setting up." },
    ],
    defaults: { titleSuffix: "", defaultDescription: "", ogImage: "", twitterHandle: "", hideFromSearch: false },
  },
  shiprocket: {
    fields: [
      { key: "defaultCourier", label: "Default courier", kind: "text", maxLength: 40, placeholder: "Delhivery" },
      { key: "trackingUrl", label: "Tracking link", kind: "text", maxLength: 300, hint: "Use {{id}} where the tracking number goes." },
      { key: "pickupNote", label: "Pickup note for your team", kind: "textarea", maxLength: 300 },
    ],
    defaults: { defaultCourier: "", trackingUrl: "https://shiprocket.co/tracking/{{id}}", pickupNote: "" },
  },
};

const EMPTY: PluginSchema = { fields: [], defaults: {} };

/** The merchant-facing settings schema for a plugin. */
export function schemaFor(app: Pick<AppDef, "id" | "kind" | "pluginType">): PluginSchema {
  if (app.kind === "config" && app.pluginType && PLUGIN_TYPES[app.pluginType]) {
    const t = PLUGIN_TYPES[app.pluginType];
    return { fields: t.fields.filter((f) => !f.adminOnly), defaults: t.defaults };
  }
  return CODE_PLUGIN_SCHEMAS[app.id] ?? EMPTY;
}

/** Effective settings: type defaults, then the plugin's presets, then what the merchant saved. */
export function resolveSettings(app: Pick<AppDef, "id" | "kind" | "pluginType" | "defaults">, saved?: PluginSettings | null): PluginSettings {
  const s = schemaFor(app);
  const out: PluginSettings = { ...s.defaults, ...(app.defaults ?? {}) };
  for (const f of s.fields) { const v = saved?.[f.key]; if (v !== undefined) out[f.key] = v; }
  return out;
}

/** Keeps only known keys, coerces types and clamps ranges. Never trusts form input. */
export function sanitizeSettings(fields: PluginField[], input: Record<string, unknown>): PluginSettings {
  const out: PluginSettings = {};
  for (const f of fields) {
    const raw = input[f.key];
    let v: PluginValue | undefined;
    if (f.kind === "toggle") v = raw === true || raw === "on" || raw === "true";
    else if (f.kind === "number") {
      const n = Number(raw);
      if (raw === undefined || raw === "" || !Number.isFinite(n)) continue;
      v = Math.min(f.max ?? 1e9, Math.max(f.min ?? 0, Math.round(n * 100) / 100));
    } else if (f.kind === "select") {
      const val = String(raw ?? "");
      if (!f.options?.some((o) => o.value === val)) continue;
      v = val;
    } else {
      if (raw === undefined) continue;
      v = String(raw).replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, f.maxLength ?? 300);
    }
    out[f.key] = v;
  }
  return out;
}

/** True for a path on the same site ("/products") or an https link. Blocks javascript: and data: links. */
export function safeLink(url: unknown): string {
  const u = String(url ?? "").trim();
  if (/^\/(?!\/)[^\s]*$/.test(u) || /^https:\/\/[^\s]+$/i.test(u)) return u;
  return "";
}

export const str = (s: PluginSettings, k: string) => String(s[k] ?? "");
export const num = (s: PluginSettings, k: string) => Number(s[k]) || 0;
export const on = (s: PluginSettings, k: string) => s[k] === true;
