import type { ThemeTokens } from "@/lib/types";

/** Shared page-builder / template-builder field metadata for section settings. */
export type BuilderField = {
  label: string;
  kind: "text" | "textarea" | "number" | "select";
  options?: [string, string][];
  hint?: string;
};

export const SECTION_BUILDER_FIELDS: Record<string, BuilderField> = {
  text: { label: "Text", kind: "text" },
  menu: { label: "Menu items", kind: "text", hint: "Separate items with |" },
  heading: { label: "Heading", kind: "text" },
  subheading: { label: "Subheading", kind: "textarea" },
  body: { label: "Text", kind: "textarea" },
  cta: { label: "Button label", kind: "text" },
  link: { label: "Link URL", kind: "text", hint: "Optional path or URL for the announcement" },
  image: { label: "Placeholder label", kind: "text", hint: "Shown while no image URL is set." },
  imageUrl: { label: "Image URL (optional)", kind: "text" },
  layout: { label: "Layout", kind: "select", options: [["split", "Split — text and image"], ["full", "Full-width image"], ["centered", "Centred text"]] },
  imageSide: { label: "Image position", kind: "select", options: [["left", "Left"], ["right", "Right"]] },
  count: { label: "Products to show", kind: "number" },
  collection: { label: "Collection", kind: "text", hint: "all, or a collection handle" },
  cardStyle: { label: "Product card style", kind: "select", options: [["standard", "Standard"], ["compact", "Compact"], ["detailed", "Detailed"], ["bordered", "Bordered"]] },
  items: { label: "Items", kind: "textarea", hint: "Use | between fields and ; between items" },
  slides: { label: "Slides", kind: "textarea", hint: "heading|subheading|cta|image; …" },
  cards: { label: "Promo cards", kind: "textarea", hint: "title|body|cta; …" },
  columns: { label: "Columns", kind: "textarea", hint: "title|body; … (or Help links for footer)" },
  links: { label: "Footer links", kind: "text", hint: "Label|path pairs separated by ; e.g. Shipping|/pages/shipping" },
  logos: { label: "Logos / brands", kind: "textarea", hint: "Brand names or image URLs, separated by ;" },
  images: { label: "Gallery images", kind: "textarea", hint: "Labels or image URLs, separated by ;" },
  videoUrl: { label: "Video URL", kind: "text", hint: "YouTube, Vimeo, or direct .mp4 URL" },
  poster: { label: "Poster / cover label", kind: "text" },
  address: { label: "Address", kind: "textarea" },
  embedUrl: { label: "Map embed URL", kind: "text", hint: "Optional Google Maps embed src" },
  endsAt: { label: "Sale ends", kind: "text", hint: "ISO date (2026-12-31T23:59:00) or hours from now (e.g. 48)" },
  autoplay: { label: "Autoplay note", kind: "select", options: [["off", "Off (scroll/stack)"], ["on", "Mark as autoplay-ready"]] },
  size: { label: "Spacer size", kind: "select", options: [["sm", "Small"], ["md", "Medium"], ["lg", "Large"]] },
  tone: { label: "Tone", kind: "select", options: [["primary", "Primary"], ["accent", "Accent"], ["soft", "Soft"]] },
  phone: { label: "WhatsApp number", kind: "text", hint: "Leave empty to use the store phone" },
};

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
  "items", "body", "slides", "cards", "columns", "logos", "images", "address", "menu", "links",
]);
