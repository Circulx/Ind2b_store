import type { CustomPage, PageKind, Section, SectionType, StoreSettings, Theme } from "@/lib/types";

/**
 * Theme content helpers shared by the editor (client) and the storefront (server). Pure functions, no I/O.
 */

/* ------------------------------------------------------------------ list settings */
/**
 * List settings (menu items, slides, FAQ…) are stored as a JSON array of rows, each row an array of strings.
 * Older themes used "a|b;c|d" text (and "A|B|C" for the header menu); those are still read.
 */
const FLAT_KEYS = new Set(["logos", "images"]);

export function readList(raw: unknown, key: string): string[][] {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return [];
  if (s.startsWith("[")) {
    try {
      const v = JSON.parse(s) as unknown;
      if (Array.isArray(v)) return v.map((row) => (Array.isArray(row) ? row : [row]).map((c) => (typeof c === "string" ? c : c == null ? "" : String(c))));
    } catch { /* fall through to the legacy format */ }
  }
  if (key === "menu") return s.split("|").map((x) => [x.trim()]).filter((r) => r[0]);
  const rows = s.split(";").map((x) => x.trim()).filter(Boolean);
  return FLAT_KEYS.has(key) ? rows.map((x) => [x]) : rows.map((x) => x.split("|").map((c) => c.trim()));
}

export const writeList = (rows: string[][]) => JSON.stringify(rows.map((r) => r.map((c) => c.replace(/\r\n/g, "\n"))));

/* ------------------------------------------------------------------ links and images */
/**
 * A link a merchant typed or picked: a path on the store ("/collections/all", "#faq"), https/http, mailto: or tel:.
 * Returns "" for anything else (javascript:, data:…). Paths are returned without the store prefix.
 */
export function cleanLink(raw: unknown): string {
  const u = typeof raw === "string" ? raw.trim() : "";
  if (!u) return "";
  if (/^\/(?!\/)[^\s]*$/.test(u)) return u;
  if (/^#[\w-]{1,60}$/.test(u)) return `/${u}`;
  if (/^https?:\/\/[^\s]+$/i.test(u)) return u;
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(u) || /^tel:\+?[\d\s-]{6,20}$/i.test(u)) return u;
  if (/^[a-z0-9][\w\-/]*$/i.test(u)) return `/${u}`;
  return "";
}
export const isExternal = (link: string) => /^(https?:|mailto:|tel:)/i.test(link);

/** Image URLs a section may show: platform uploads (/media/…) or https. */
export const cleanImage = (raw: unknown) => {
  const u = typeof raw === "string" ? raw.trim() : "";
  return /^\/media\/[\w/.-]+$/.test(u) || /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : "";
};

/* ------------------------------------------------------------------ pages */
export const CHROME_TYPES: SectionType[] = ["announcement", "header", "footer"];
export const isChrome = (t: SectionType) => CHROME_TYPES.includes(t);
export const MAIN_TYPES: Record<PageKind, SectionType> = { product: "main-product", collection: "main-collection", cart: "main-cart" };
export const MAIN_SECTION_TYPES = Object.values(MAIN_TYPES);
export const PAGE_KINDS = Object.keys(MAIN_TYPES) as PageKind[];
export const PAGE_KIND_LABELS: Record<PageKind, string> = { product: "Product page", collection: "Collection page", cart: "Cart page" };

export const MAIN_DEFAULTS: Record<PageKind, Section["settings"]> = {
  product: { imageRatio: "portrait", showBreadcrumbs: true, showHighlights: true, showGallery: true },
  collection: { columns: 4, showSearch: true, showCollections: true, cardStyle: "standard", intro: "" },
  cart: { heading: "Your cart", note: "", showDiscount: true, checkoutLabel: "Checkout", emptyText: "Your cart is empty" },
};

/** Sections of a store page; themes saved before page editing get just the core block. */
export function pageSections(theme: Pick<Theme, "pages">, kind: PageKind): Section[] {
  const saved = theme.pages?.[kind];
  if (saved?.some((s) => s.type === MAIN_TYPES[kind])) return saved;
  return [{ id: `main-${kind}`, type: MAIN_TYPES[kind], settings: { ...MAIN_DEFAULTS[kind] } }];
}

export const HANDLE_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
export const toHandle = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export function findCustomPage(theme: Pick<Theme, "customPages">, handle: string): CustomPage | undefined {
  return theme.customPages?.find((p) => p.handle === handle);
}

/* ------------------------------------------------------------------ ready-made pages */
type StoreInfo = { name: string; settings: Pick<StoreSettings, "email" | "phone" | "address" | "shipping"> };
const rupees = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
const sid = (handle: string, n: number) => `p${handle.replace(/-/g, "").slice(0, 20)}${n}`;

export type PagePreset = { handle: string; title: string; description: string; sections: (store: StoreInfo) => Section[] };

const text = (handle: string, heading: string, body: string, n = 1): Section => ({ id: sid(handle, n), type: "page-text", settings: { heading, body } });

/**
 * Starting points for new pages. Shipping, returns and privacy are also shown at /pages/<handle> when the
 * merchant has not made their own, so the footer links of every template work out of the box.
 */
export const PAGE_PRESETS: PagePreset[] = [
  {
    handle: "about", title: "About us", description: "Your story, what you make and why.",
    sections: (s): Section[] => [
      { id: sid("about", 1), type: "image-with-text", settings: { heading: `About ${s.name}`, body: "Tell shoppers who you are, where your products come from and what makes them special.", imageSide: "left" } },
      { id: sid("about", 2), type: "multi-column", settings: { heading: "What we stand for", columns: writeList([["Quality", "Every piece is checked before it ships."], ["Fair prices", "We work directly with makers."], ["Care", "Real people answer your messages."]]), count: 3 } },
    ],
  },
  {
    handle: "contact", title: "Contact us", description: "A contact form with your email and phone.",
    sections: (s): Section[] => [
      { id: sid("contact", 1), type: "contact-form", settings: { heading: "Contact us", body: `Questions about an order or a product? Write to us and ${s.name} will reply within one working day.` } },
      ...(s.settings.address ? [{ id: sid("contact", 2), type: "map" as const, settings: { heading: "Visit us", address: s.settings.address, embedUrl: "" } }] : []),
    ],
  },
  {
    handle: "faq", title: "FAQs", description: "Common questions about orders, shipping and returns.",
    sections: () => [{ id: sid("faq", 1), type: "faq", settings: { heading: "Frequently asked questions", items: writeList([["How long does delivery take?", "Most orders arrive in 3–5 working days."], ["Can I pay cash on delivery?", "Yes, on most orders."], ["How do I return an item?", "Write to us within 7 days of delivery."]]) } }],
  },
  {
    handle: "shipping", title: "Shipping & delivery", description: "Delivery times and charges.",
    sections: (s) => {
      const { flatRatePaise, freeAbovePaise } = s.settings.shipping;
      const charge = flatRatePaise > 0 ? `Delivery costs ${rupees(flatRatePaise)} per order${freeAbovePaise ? ` and is free on orders above ${rupees(freeAbovePaise)}` : ""}.` : "Delivery is free on every order.";
      return [text("shipping", "Shipping & delivery", `We ship across India.\n\n${charge}\n\nOrders are packed within 1–2 working days and usually arrive in 3–7 working days, depending on your pin code. You get a tracking link by email once your order ships.\n\nQuestions? Write to ${s.settings.email || "us"}.`)];
    },
  },
  {
    handle: "returns", title: "Returns & refunds", description: "How returns and refunds work.",
    sections: (s) => [text("returns", "Returns & refunds", `You can return unused items in their original packaging within 7 days of delivery.\n\nTo start a return, write to ${s.settings.email || "us"} with your order number. Once we receive and check the item, we refund the amount to your original payment method within 5–7 working days. Cash on delivery orders are refunded to your bank account or UPI.\n\nItems that are damaged in transit are replaced free of charge. Please share a photo within 48 hours of delivery.`)],
  },
  {
    handle: "privacy", title: "Privacy policy", description: "What data you collect and why.",
    sections: (s) => [text("privacy", "Privacy policy", `${s.name} collects only the details needed to deliver your order: your name, address, phone number and email.\n\nWe use them to process and ship orders, send order updates and, if you agree, occasional offers. We never sell your data. Payments are handled by our payment partner; we do not store card details.\n\nYou can ask us to see, correct or delete your data at any time by writing to ${s.settings.email || "us"}.`)],
  },
  {
    handle: "terms", title: "Terms of service", description: "The rules for buying from your store.",
    sections: (s) => [text("terms", "Terms of service", `By placing an order with ${s.name} you agree to these terms.\n\nPrices are in Indian rupees and include GST where shown. We may cancel an order if an item is out of stock or the price was shown in error; any payment is refunded in full.\n\nProduct colours may look slightly different on your screen. Our liability is limited to the value of the order.`)],
  },
];

export const BLANK_PAGE: PagePreset = {
  handle: "new-page", title: "New page", description: "Start from an empty page.",
  sections: () => [text("new-page", "New page", "Write your page text here.")],
};

/** Built-in page for /pages/<handle> when the merchant has not made one (footer policy links). */
export function fallbackPage(handle: string, store: StoreInfo): CustomPage | undefined {
  const p = PAGE_PRESETS.find((x) => x.handle === handle && ["contact", "shipping", "returns", "privacy", "terms"].includes(x.handle));
  return p ? { id: `builtin-${p.handle}`, handle: p.handle, title: p.title, sections: p.sections(store) } : undefined;
}
