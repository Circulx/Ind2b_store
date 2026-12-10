import "server-only";
import { APPS as DEFAULT_APPS, TEMPLATES as DEFAULT_TEMPLATES } from "../db/catalog";
import { connectDb } from "../db/connect";
import { AppModel, AppReviewModel, TemplateModel, type AppDoc, type TemplateDoc } from "../db/models";
import type { AppDef, Section, StoreCategory, Template, Theme, ThemeTokens } from "../types";
import { normalizeTokens } from "../theme-tokens";

/**
 * Store templates and the plugin catalogue, stored in MongoDB (collections "templates" and "apps").
 *
 * src/lib/db/catalog.ts only provides the defaults: on first use every template / plugin that is not in
 * the database yet is inserted ($setOnInsert, so saved changes are never overwritten). From then on
 * every page, console and Server Action reads them from MongoDB.
 */

/* ================================================================ templates */
const toTemplate = (d: Pick<TemplateDoc, "_id" | "name" | "tagline" | "bestFor" | "free" | "tokens" | "sections" | "active">): Template => ({
  id: d._id, name: d.name, tagline: d.tagline ?? "", bestFor: (d.bestFor ?? []) as StoreCategory[], free: d.free !== false,
  tokens: normalizeTokens(d.tokens as ThemeTokens), sections: (d.sections ?? []) as Section[], active: d.active !== false,
});

const SECTION_TYPES = new Set<string>([
  "announcement", "header", "hero", "featured-products", "collection-list", "image-with-text",
  "rich-text", "testimonials", "newsletter", "footer",
  "slideshow", "promo-cards", "trust-badges", "countdown", "faq", "logo-cloud",
  "multi-column", "video", "contact-form", "map", "cta-banner", "stats", "gallery",
  "shipping-banner", "spacer",
  "rfq-form", "reviews", "whatsapp-button",
]);

const TOKEN_FONTS = new Set(["sans", "serif", "display", "rounded", "mono"]);
const TOKEN_CARDS = new Set(["flat", "bordered", "elevated"]);
const COLOUR = /^#[0-9A-Fa-f]{6}$/;
const LONG_SETTING_KEYS = new Set(["items", "body", "slides", "cards", "columns", "logos", "images", "address", "menu", "links"]);

/** Handle used as the MongoDB _id: lowercase letters, digits and hyphens. */
export function templateIdFromName(name: string) {
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return base || "template";
}

function assertTokens(tokens: ThemeTokens): ThemeTokens {
  if (!COLOUR.test(tokens.primary) || !COLOUR.test(tokens.accent) || !COLOUR.test(tokens.background)
    || !COLOUR.test(tokens.text) || !COLOUR.test(tokens.onPrimary) || !COLOUR.test(tokens.onAccent)) {
    throw new Error("invalid_tokens");
  }
  const surface = COLOUR.test(tokens.surface) ? tokens.surface : tokens.background;
  const muted = COLOUR.test(tokens.muted) ? tokens.muted : "#6B7280";
  const border = COLOUR.test(tokens.border) ? tokens.border : "#E5E7EB";
  if (!TOKEN_FONTS.has(tokens.font)) throw new Error("invalid_tokens");
  const cardStyle = TOKEN_CARDS.has(tokens.cardStyle) ? tokens.cardStyle : "flat";
  const radius = Math.max(0, Math.min(24, Math.round(Number(tokens.radius) || 0)));
  return { ...tokens, surface, muted, border, cardStyle, radius };
}

function assertSections(sections: Section[]): Section[] {
  if (!Array.isArray(sections) || sections.length < 2 || sections.length > 40) throw new Error("invalid_sections");
  const out: Section[] = [];
  for (const s of sections) {
    if (!s || typeof s !== "object") throw new Error("invalid_sections");
    const id = String(s.id ?? "").slice(0, 40);
    const type = String(s.type ?? "");
    if (!/^s[A-Za-z0-9_-]{2,40}$/.test(id) && !/^[a-z][a-z0-9_-]{0,39}$/.test(id)) throw new Error("invalid_sections");
    if (!SECTION_TYPES.has(type)) throw new Error("invalid_sections");
    const settings: Section["settings"] = {};
    for (const [k, v] of Object.entries(s.settings ?? {})) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(k)) continue;
      if (typeof v === "string") settings[k] = v.slice(0, LONG_SETTING_KEYS.has(k) ? 4000 : 500);
      else if (typeof v === "number" && Number.isFinite(v)) settings[k] = Math.max(0, Math.min(100, Math.round(v)));
      else if (typeof v === "boolean") settings[k] = v;
    }
    out.push({ id, type: type as Section["type"], ...(s.hidden ? { hidden: true } : {}), settings });
  }
  return out;
}

export type TemplateInput = {
  name: string; tagline: string; bestFor: StoreCategory[]; free: boolean;
  tokens: ThemeTokens; sections: Section[]; active?: boolean;
};

/** Creates a new store template in MongoDB. Id is derived from the name (or an explicit id). */
export async function createTemplate(input: TemplateInput & { id?: string }): Promise<Template> {
  await ensureTemplates();
  const name = input.name.trim().slice(0, 60);
  if (name.length < 2) throw new Error("invalid_name");
  let id = (input.id?.trim() || templateIdFromName(name)).toLowerCase();
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(id)) throw new Error("invalid_id");
  if (await TemplateModel.exists({ _id: id })) {
    // Keep the handle unique: aarambh → aarambh-2, aarambh-3, …
    let n = 2;
    while (n < 100 && (await TemplateModel.exists({ _id: `${id}-${n}` }))) n += 1;
    if (n >= 100) throw new Error("id_taken");
    id = `${id}-${n}`;
  }
  const tokens = assertTokens(input.tokens);
  const sections = assertSections(input.sections);
  const bestFor = [...new Set(input.bestFor)].slice(0, 6) as StoreCategory[];
  const now = new Date();
  const order = ((await TemplateModel.findOne({}, { order: 1 }).sort({ order: -1 }).lean())?.order ?? 0) + 1;
  await TemplateModel.create({
    _id: id, name, tagline: input.tagline.trim().slice(0, 160), bestFor, free: !!input.free,
    tokens, sections, order, active: input.active !== false, createdAt: now, updatedAt: now,
  });
  return (await getTemplate(id))!;
}

/** Updates an existing template. Stores that already copied it keep their own theme. */
export async function updateTemplate(id: string, input: TemplateInput): Promise<Template> {
  await ensureTemplates();
  const existing = await TemplateModel.findById(String(id)).lean();
  if (!existing) throw new Error("not_found");
  const name = input.name.trim().slice(0, 60);
  if (name.length < 2) throw new Error("invalid_name");
  const tokens = assertTokens(input.tokens);
  const sections = assertSections(input.sections);
  const bestFor = [...new Set(input.bestFor)].slice(0, 6) as StoreCategory[];
  await TemplateModel.updateOne({ _id: existing._id }, {
    $set: {
      name, tagline: input.tagline.trim().slice(0, 160), bestFor, free: !!input.free,
      tokens, sections, active: input.active !== false, updatedAt: new Date(),
    },
  });
  return (await getTemplate(existing._id))!;
}

/** Soft-hide (or restore) a template from merchant galleries without deleting it. */
export async function setTemplateActive(id: string, active: boolean): Promise<Template> {
  await ensureTemplates();
  const res = await TemplateModel.updateOne({ _id: String(id) }, { $set: { active: !!active, updatedAt: new Date() } });
  if (res.matchedCount === 0) throw new Error("not_found");
  return (await getTemplate(String(id)))!;
}

async function ensureTemplates() {
  await connectDb();
  const have = new Set((await TemplateModel.find({}, { _id: 1 }).lean()).map((t) => t._id));
  const missing = DEFAULT_TEMPLATES.map((t, i) => ({ t, i })).filter(({ t }) => !have.has(t.id));
  if (!missing.length) return;
  const now = new Date();
  await Promise.all(missing.map(({ t, i }) => TemplateModel.updateOne({ _id: t.id }, {
    $setOnInsert: {
      name: t.name, tagline: t.tagline, bestFor: t.bestFor, free: t.free, tokens: { ...t.tokens }, sections: structuredClone(t.sections),
      order: i, active: true, createdAt: now, updatedAt: now,
    },
  }, { upsert: true })));
}

/** Templates shown in the gallery, the start wizard and the dashboard (active ones, in catalogue order). */
export async function listTemplates(opts: { includeInactive?: boolean } = {}): Promise<Template[]> {   // GET /themes/templates
  await ensureTemplates();
  const rows = await TemplateModel.find(opts.includeInactive ? {} : { active: { $ne: false } }).sort({ order: 1, _id: 1 }).lean();
  return rows.map(toTemplate);
}

export async function getTemplate(id: string): Promise<Template | undefined> {
  await ensureTemplates();
  const r = await TemplateModel.findById(String(id)).lean();
  return r ? toTemplate(r) : undefined;
}

/** A fresh theme copied from a template (the store keeps its own copy). Unknown ids fall back to the first template. */
export async function themeFromTemplate(templateId: string, version = 1): Promise<Theme> {
  const t = (await getTemplate(templateId)) ?? (await listTemplates())[0];
  if (!t) throw new Error("no_templates");
  // A plain JSON copy: the store's theme must never share objects with the template document.
  return { templateId: t.id, version, tokens: JSON.parse(JSON.stringify(t.tokens)), sections: JSON.parse(JSON.stringify(t.sections)) };
}

/* ================================================================ plugins */
const toApp = (d: AppDoc): AppDef => ({
  id: d._id, name: d.name, developer: d.developer ?? "", category: d.category as AppDef["category"], summary: d.summary ?? "",
  description: d.description ?? "", pricing: d.pricing ?? "", rating: d.rating ?? 0, installs: d.installs ?? 0, builtIn: !!d.builtIn,
  extensions: (d.extensions ?? []) as AppDef["extensions"], ...(d.sections?.length ? { sections: d.sections as AppDef["sections"] } : {}),
  status: d.status,
});

async function ensureApps() {
  await connectDb();
  const have = new Set((await AppModel.find({}, { _id: 1 }).lean()).map((a) => a._id));
  const missing = DEFAULT_APPS.map((a, i) => ({ a, i })).filter(({ a }) => !have.has(a.id));
  if (!missing.length) return;
  // Review decisions made before plugins were stored in MongoDB are kept.
  const reviews = new Map((await AppReviewModel.find({ _id: { $in: missing.map(({ a }) => a.id) } }).lean()).map((r) => [r._id, r.status]));
  const now = new Date();
  await Promise.all(missing.map(({ a, i }) => AppModel.updateOne({ _id: a.id }, {
    $setOnInsert: {
      name: a.name, developer: a.developer, category: a.category, summary: a.summary, description: a.description, pricing: a.pricing,
      rating: a.rating, installs: a.installs, builtIn: a.builtIn, extensions: a.extensions, sections: a.sections ?? [],
      status: (reviews.get(a.id) as AppDef["status"] | undefined) ?? a.status, order: i, createdAt: now, updatedAt: now,
    },
  }, { upsert: true })));
}

/** Every plugin with its current listing status, from MongoDB. */
export async function listAllApps(): Promise<AppDef[]> {
  await ensureApps();
  return (await AppModel.find({}).sort({ order: 1, _id: 1 }).lean()).map(toApp);
}

export async function findApp(id: string): Promise<AppDef | undefined> {
  await ensureApps();
  const r = await AppModel.findById(String(id)).lean();
  return r ? toApp(r) : undefined;
}

export async function isKnownApp(id: string) {
  return !!(await findApp(id));
}

/** Records a review decision: the plugin's status in "apps" and the decision note in "appreviews". */
export async function setAppStatus(appId: string, status: AppDef["status"], note?: string) {               // POST /apps/{id}/review
  await ensureApps();
  const now = new Date();
  const res = await AppModel.updateOne({ _id: String(appId) }, { $set: { status, updatedAt: now } });
  if (res.matchedCount === 0) throw new Error("unknown_app");
  await AppReviewModel.updateOne({ _id: String(appId) }, note ? { $set: { status, note, updatedAt: now } } : { $set: { status, updatedAt: now }, $unset: { note: 1 } }, { upsert: true });
}
