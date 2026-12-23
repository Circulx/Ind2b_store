import type { SectionType, ThemeTokens } from "@/lib/types";

/** Shared page-builder / template-builder field metadata for section settings. */
export type BuilderField = {
  label: string;
  kind: "text" | "textarea" | "number" | "select" | "toggle" | "link" | "collection";
  options?: [string, string][];
  hint?: string;
  min?: number;
  max?: number;
};

const LINK_HINT = "Pick a page of your store or paste a full https:// address.";
const SOCIAL = (name: string): BuilderField => ({ label: `${name} page`, kind: "text", hint: "Full https:// address. Leave empty to hide." });

export const SECTION_BUILDER_FIELDS: Record<string, BuilderField> = {
  text: { label: "Text", kind: "text" },
  heading: { label: "Heading", kind: "text" },
  subheading: { label: "Subheading", kind: "textarea" },
  body: { label: "Text", kind: "textarea" },
  cta: { label: "Button label", kind: "text" },
  link: { label: "Button link", kind: "link", hint: LINK_HINT },
  image: { label: "Placeholder label", kind: "text", hint: "Shown while no image is set." },
  imageUrl: { label: "Image URL (optional)", kind: "text" },
  layout: { label: "Layout", kind: "select", options: [["split", "Split — text and image"], ["full", "Full-width image"], ["centered", "Centred text"]] },
  imageSide: { label: "Image position", kind: "select", options: [["left", "Left"], ["right", "Right"]] },
  count: { label: "Products to show", kind: "number", min: 1, max: 24 },
  collection: { label: "Collection", kind: "collection" },
  cardStyle: { label: "Product card style", kind: "select", options: [["standard", "Standard"], ["compact", "Compact"], ["detailed", "Detailed"], ["bordered", "Bordered"]] },
  videoUrl: { label: "Video URL", kind: "text", hint: "YouTube, Vimeo, or direct .mp4 URL" },
  poster: { label: "Poster / cover label", kind: "text" },
  address: { label: "Address", kind: "textarea" },
  embedUrl: { label: "Google Maps embed link", kind: "text", hint: "In Google Maps: Share → Embed a map → copy the link inside src=\"…\"." },
  endsAt: { label: "Sale ends", kind: "text", hint: "Date and time (2026-12-31T23:59) or hours from now (e.g. 48)" },
  autoplay: { label: "Autoplay note", kind: "select", options: [["off", "Off (scroll/stack)"], ["on", "Mark as autoplay-ready"]] },
  size: { label: "Spacer size", kind: "select", options: [["sm", "Small"], ["md", "Medium"], ["lg", "Large"]] },
  tone: { label: "Tone", kind: "select", options: [["primary", "Primary"], ["accent", "Accent"], ["soft", "Soft"]] },
  phone: { label: "WhatsApp number", kind: "text", hint: "Leave empty to use the store phone" },
  align: { label: "Alignment", kind: "select", options: [["left", "Left"], ["center", "Centred"]] },
  // header
  logoSize: { label: "Logo size", kind: "select", options: [["sm", "Small"], ["md", "Medium"], ["lg", "Large"]], hint: "Upload the logo in Settings → Store details." },
  sticky: { label: "Keep the header visible while scrolling", kind: "toggle" },
  showSearch: { label: "Show search icon", kind: "toggle" },
  showAccount: { label: "Show account icon", kind: "toggle" },
  // footer
  linksHeading: { label: "Links column title", kind: "text" },
  showContact: { label: "Show email, phone and GSTIN", kind: "toggle" },
  instagram: SOCIAL("Instagram"), facebook: SOCIAL("Facebook"), youtube: SOCIAL("YouTube"), x: SOCIAL("X / Twitter"), linkedin: SOCIAL("LinkedIn"),
  // page cores
  imageRatio: { label: "Photo shape", kind: "select", options: [["portrait", "Portrait (4:5)"], ["square", "Square"], ["landscape", "Landscape (4:3)"]] },
  showBreadcrumbs: { label: "Show breadcrumbs", kind: "toggle" },
  showHighlights: { label: "Show delivery, COD and GST notes", kind: "toggle" },
  showGallery: { label: "Show extra photos", kind: "toggle" },
  showCollections: { label: "Show collection buttons", kind: "toggle" },
  intro: { label: "Text under the title", kind: "textarea" },
  note: { label: "Note under the cart", kind: "textarea", hint: "For example delivery times or a gift-wrap note." },
  showDiscount: { label: "Show the discount code box", kind: "toggle" },
  checkoutLabel: { label: "Checkout button label", kind: "text" },
  emptyText: { label: "Empty cart message", kind: "text" },
};

/** Settings whose meaning depends on the section (key: "type.setting"). */
const TYPE_FIELDS: Record<string, BuilderField> = {
  "announcement.link": { label: "Link (optional)", kind: "link", hint: "Where the bar goes when clicked." },
  "announcement.cta": { label: "Link text (optional)", kind: "text" },
  "promo-cards.columns": { label: "Cards per row", kind: "number", min: 2, max: 4 },
  "multi-column.count": { label: "Columns per row", kind: "number", min: 2, max: 4 },
  "main-collection.columns": { label: "Products per row (desktop)", kind: "number", min: 2, max: 4 },
  "main-collection.showSearch": { label: "Show search and sort", kind: "toggle" },
  "main-cart.heading": { label: "Page title", kind: "text" },
  "page-text.body": { label: "Text", kind: "textarea", hint: "Leave a blank line to start a new paragraph." },
  "footer.text": { label: "Short text under your store name", kind: "textarea" },
};

/* ------------------------------------------------------------------ list settings */
export type ListColumn = { label: string; kind: "text" | "textarea" | "link" | "image" | "icon"; placeholder?: string };
export type ListField = { label: string; item: string; max: number; columns: ListColumn[]; hint?: string };

const C = {
  label: { label: "Label", kind: "text" } as ListColumn,
  link: { label: "Link", kind: "link" } as ListColumn,
  title: { label: "Title", kind: "text" } as ListColumn,
  body: { label: "Text", kind: "textarea" } as ListColumn,
  cta: { label: "Button label", kind: "text" } as ListColumn,
};

/** Editors for settings that hold a list of items (key: "type.setting"). */
export const LIST_FIELDS: Record<string, ListField> = {
  "header.menu": { label: "Menu", item: "Menu item", max: 8, columns: [C.label, C.link] },
  "footer.links": { label: "Footer links", item: "Link", max: 10, columns: [C.label, C.link] },
  "footer.columns": { label: "Extra columns", item: "Column", max: 3, columns: [C.title, C.body] },
  "slideshow.slides": { label: "Slides", item: "Slide", max: 6, columns: [{ label: "Heading", kind: "text" }, { label: "Text", kind: "textarea" }, C.cta, { label: "Image", kind: "image" }, { label: "Button link", kind: "link" }] },
  "promo-cards.cards": { label: "Cards", item: "Card", max: 8, columns: [C.title, C.body, C.cta, { label: "Button link", kind: "link" }] },
  "trust-badges.items": { label: "Badges", item: "Badge", max: 8, columns: [{ label: "Icon", kind: "icon" }, C.title, { label: "Text", kind: "text" }] },
  "testimonials.items": { label: "Testimonials", item: "Testimonial", max: 9, columns: [{ label: "Quote", kind: "textarea" }, { label: "Name", kind: "text" }] },
  "faq.items": { label: "Questions", item: "Question", max: 20, columns: [{ label: "Question", kind: "text" }, { label: "Answer", kind: "textarea" }] },
  "stats.items": { label: "Numbers", item: "Number", max: 8, columns: [{ label: "Value", kind: "text", placeholder: "10k+" }, { label: "Label", kind: "text" }] },
  "multi-column.columns": { label: "Columns", item: "Column", max: 6, columns: [C.title, C.body] },
  "logo-cloud.logos": { label: "Logos", item: "Logo", max: 16, columns: [{ label: "Brand name", kind: "text" }, { label: "Logo image (optional)", kind: "image" }] },
  "gallery.images": { label: "Images", item: "Image", max: 18, columns: [{ label: "Caption", kind: "text" }, { label: "Image", kind: "image" }] },
};

export const TRUST_ICON_OPTIONS: [string, string][] = [
  ["truck", "Delivery"], ["shield", "Shield"], ["lock", "Lock"], ["undo", "Returns"], ["star", "Star"], ["chat", "Support"], ["pin", "Location"], ["tag", "Price tag"], ["check", "Tick"],
];

export const listFieldFor = (type: SectionType, key: string): ListField | undefined => LIST_FIELDS[`${type}.${key}`];
export const fieldFor = (type: SectionType, key: string): BuilderField =>
  TYPE_FIELDS[`${type}.${key}`] ?? SECTION_BUILDER_FIELDS[key] ?? { label: key, kind: "text" };

/** Settings never shown as fields (images have their own upload control). */
export const HIDDEN_SETTING_KEYS = new Set(["imageId", "imageUrl"]);

export const TOKEN_COLOUR_FIELDS: [keyof ThemeTokens, string][] = [
  ["primary", "Primary (buttons, bars)"],
  ["onPrimary", "Text on primary"],
  ["accent", "Accent (badges, highlights)"],
  ["onAccent", "Text on accent"],
  ["background", "Page background"],
  ["surface", "Card / surface"],
  ["text", "Body text"],
  ["muted", "Muted text"],
  ["border", "Borders"],
];

export const FONT_OPTIONS: [ThemeTokens["font"], string][] = [
  ["sans", "Sans — clean and modern"],
  ["serif", "Serif — editorial"],
  ["display", "Display — bold"],
  ["rounded", "Rounded — friendly"],
  ["mono", "Mono — technical / B2B"],
];

export const CARD_STYLE_OPTIONS: [ThemeTokens["cardStyle"], string][] = [
  ["flat", "Flat"],
  ["bordered", "Bordered"],
  ["elevated", "Elevated (shadow)"],
];

/** Long multi-item settings that need a higher character limit when saving. */
export const LONG_SETTING_KEYS = new Set([
  "items", "body", "slides", "cards", "columns", "logos", "images", "address", "menu", "links", "intro", "note",
]);
