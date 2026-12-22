"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { publishTheme, restoreThemeVersion, saveDraftTheme, type PageKind, type Section, type SectionType } from "@/lib/services";
import { SECTION_REQUIRES_APP } from "@/components/sections";
import { LONG_SETTING_KEYS } from "@/components/sections/builder-fields";
import { normalizeTokens } from "@/lib/theme-tokens";
import { HANDLE_RE, MAIN_DEFAULTS, MAIN_SECTION_TYPES, MAIN_TYPES, PAGE_KINDS } from "@/lib/theme-content";
import { requireStore } from "@/lib/portals/merchant";
import { auditOwner } from "@/lib/security/audit";
import { deleteUnusedMedia, mediaIdsForUrls, resolveImages } from "@/lib/media";

const TYPES = [
  "announcement", "header", "hero", "featured-products", "collection-list", "image-with-text",
  "rich-text", "testimonials", "newsletter", "footer",
  "slideshow", "promo-cards", "trust-badges", "countdown", "faq", "logo-cloud",
  "multi-column", "video", "contact-form", "map", "cta-banner", "stats", "gallery",
  "shipping-banner", "spacer", "page-text",
  "main-product", "main-collection", "main-cart",
  "rfq-form", "reviews", "whatsapp-button",
] as const satisfies readonly SectionType[];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colours must be #RRGGBB");
const sectionList = z.array(z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
  type: z.enum(TYPES),
  hidden: z.boolean().optional(),
  settings: z.record(z.string().regex(/^[a-zA-Z]{1,30}$/), z.union([z.string().max(8000), z.number().finite(), z.boolean()]))
    .refine((o) => Object.keys(o).length <= 24, "Too many settings")
    .superRefine((o, ctx) => {
      for (const [k, v] of Object.entries(o)) {
        if (typeof v === "string" && v.length > (LONG_SETTING_KEYS.has(k) ? 8000 : 500)) {
          ctx.addIssue({ code: "custom", message: `Setting “${k}” is too long` });
        }
      }
    }),
})).max(40, "A page can have at most 40 sections.");

const themeInput = z.object({
  sections: sectionList,
  tokens: z.object({
    primary: hex, accent: hex, background: hex, text: hex, onPrimary: hex, onAccent: hex,
    surface: hex, muted: hex, border: hex,
    radius: z.number().int().min(0).max(24),
    font: z.enum(["sans", "serif", "display", "rounded", "mono"]),
    cardStyle: z.enum(["flat", "bordered", "elevated"]),
  }),
  pages: z.object({ product: sectionList.optional(), collection: sectionList.optional(), cart: sectionList.optional() }).default({}),
  customPages: z.array(z.object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
    handle: z.string().regex(HANDLE_RE, "Page addresses can use letters, numbers and dashes."),
    title: z.string().trim().min(1, "Every page needs a title.").max(80),
    description: z.string().trim().max(300).optional(),
    sections: sectionList,
  })).max(20, "A store can have at most 20 pages.").default([]),
  brand: z.object({ faviconId: z.string().max(40).optional(), faviconUrl: z.string().max(500).optional() }).default({}),
});

export type SaveResult = { ok: true; savedAt: string; published?: number } | { ok: false; error: string };

const MEDIA_ID = /med_[A-Za-z0-9_-]{6,20}/g;
const MEDIA_URL = /\/media\/[\w/.-]+|https:\/\/res\.cloudinary\.com\/[\w/.,-]+/g;
const diff = (a: string[], b: string[]) => { const keep = new Set(b); return [...new Set(a)].filter((x) => !keep.has(x)); };

/** Loads an earlier published design into the draft. Shoppers keep the live design until the merchant publishes. */
export async function restoreVersion(version: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const { session, store } = await requireStore();
  if (!Number.isInteger(version) || version < 1) return { ok: false, error: "Unknown version" };
  try {
    await restoreThemeVersion(store.id, version);
  } catch {
    return { ok: false, error: "That version is no longer in your history." };
  }
  await auditOwner(session, "design_restored", store.id, { version });
  return { ok: true };
}

/** Saves the page-builder draft. Shoppers keep seeing the published theme until Publish. */
export async function saveDraft(input: unknown, publish = false): Promise<SaveResult> {
  const { session, store } = await requireStore();
  const parsed = themeInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid theme" };
  const data = parsed.data;

  // App-provided sections are only allowed while their app is installed; core blocks only on their own page.
  const allowed = (s: Section) => !SECTION_REQUIRES_APP[s.type] || store.installedApps.includes(SECTION_REQUIRES_APP[s.type]!);
  const body = (list: Section[]) => list.filter((s) => allowed(s) && !MAIN_SECTION_TYPES.includes(s.type));
  const sections = body(data.sections as Section[]);
  const pages: Partial<Record<PageKind, Section[]>> = {};
  for (const kind of PAGE_KINDS) {
    const list = data.pages[kind] as Section[] | undefined;
    if (!list) continue;
    const main = list.find((s) => s.type === MAIN_TYPES[kind]);
    const rest = list.filter((s) => allowed(s) && !MAIN_SECTION_TYPES.includes(s.type));
    pages[kind] = main ? list.filter((s) => s === main || rest.includes(s)).map((s) => (s === main ? { ...s, hidden: undefined } : s))
      : [{ id: `main-${kind}`, type: MAIN_TYPES[kind], settings: { ...MAIN_DEFAULTS[kind] } }, ...rest];
  }
  const handles = new Set<string>();
  const customPages = data.customPages.map((p) => ({ ...p, sections: body(p.sections as Section[]) }));
  for (const p of customPages) {
    if (handles.has(p.handle)) return { ok: false, error: `Two pages use the address /pages/${p.handle}. Change one of them.` };
    handles.add(p.handle);
  }

  // Section images and the favicon: only images uploaded to this store; URLs always come from the database.
  const every = [sections, ...Object.values(pages), ...customPages.map((p) => p.sections)].flat();
  const ids = [...every.map((s) => s.settings.imageId), data.brand.faviconId].filter((v): v is string => typeof v === "string");
  const images = new Map((await resolveImages(store.id, ids, [], 200)).map((i) => [i.id, i]));
  for (const s of every) {
    const img = typeof s.settings.imageId === "string" ? images.get(s.settings.imageId) : undefined;
    delete s.settings.imageUrl;
    if (img) s.settings.imageUrl = img.url; else delete s.settings.imageId;
  }
  const fav = data.brand.faviconId ? images.get(data.brand.faviconId) : undefined;
  const brand = fav ? { faviconId: fav.id, faviconUrl: fav.url } : {};

  const next = { sections, tokens: normalizeTokens(data.tokens), pages, customPages, brand };
  if (JSON.stringify(next).length > 600_000) return { ok: false, error: "Your store design is too large. Remove some sections or pages." };

  let before = JSON.stringify([store.theme, store.draftTheme]);
  await saveDraftTheme(store.id, next);
  let published: number | undefined;
  if (publish) {
    const res = await publishTheme(store.id, { id: session.userId, name: session.name });
    published = res.theme.version;
    before += res.pruned;
    await auditOwner(session, "design_published", store.id, { version: published, pages: customPages.length });
    revalidatePath("/dashboard", "layout");
  }
  // Images no longer used by the live theme, the draft or the publish history (and nowhere else) are deleted.
  const after = JSON.stringify(publish ? [next] : [store.theme, next]);
  const droppedIds = diff(before.match(MEDIA_ID) ?? [], after.match(MEDIA_ID) ?? []);
  const droppedUrls = diff(before.match(MEDIA_URL) ?? [], after.match(MEDIA_URL) ?? []);
  const dropped = [...droppedIds, ...(droppedUrls.length ? await mediaIdsForUrls(store.id, droppedUrls) : [])];
  if (dropped.length) await deleteUnusedMedia(store.id, dropped);
  return { ok: true, savedAt: new Date().toISOString(), published };
}
