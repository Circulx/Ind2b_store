import type { Section, StoreCategory, Template, ThemeTokens } from "@/lib/types";
import { SECTION_DEFAULTS } from "@/components/sections";
import { normalizeTokens } from "@/lib/theme-tokens";

export type TemplateDraft = {
  name: string; tagline: string; bestFor: StoreCategory[]; free: boolean; active: boolean;
  sections: Section[]; tokens: ThemeTokens;
};

const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const DEFAULT_TOKENS: ThemeTokens = normalizeTokens({
  primary: "#0B5F5C", accent: "#E07B22", background: "#FFFFFF", text: "#16202A",
  onPrimary: "#FFFFFF", onAccent: "#16202A", radius: 8, font: "sans",
});

/** Starter layout taken from the existing Aarambh-style free templates. */
export function defaultTemplateDraft(): TemplateDraft {
  return {
    name: "", tagline: "", bestFor: ["other"], free: true, active: true,
    tokens: { ...DEFAULT_TOKENS },
    sections: [
      { id: newId(), type: "announcement", settings: { ...SECTION_DEFAULTS.announcement } },
      { id: newId(), type: "header", settings: { ...SECTION_DEFAULTS.header } },
      { id: newId(), type: "hero", settings: { ...SECTION_DEFAULTS.hero } },
      { id: newId(), type: "featured-products", settings: { ...SECTION_DEFAULTS["featured-products"] } },
      { id: newId(), type: "image-with-text", settings: { ...SECTION_DEFAULTS["image-with-text"] } },
      { id: newId(), type: "newsletter", settings: { ...SECTION_DEFAULTS.newsletter } },
      { id: newId(), type: "footer", settings: { ...SECTION_DEFAULTS.footer } },
    ],
  };
}

export function draftFromTemplate(t: Template): TemplateDraft {
  return {
    name: t.name, tagline: t.tagline, bestFor: t.bestFor.length ? [...t.bestFor] : ["other"],
    free: t.free, active: t.active !== false,
    tokens: normalizeTokens(t.tokens),
    sections: t.sections.map((s) => ({ ...s, settings: { ...s.settings } })),
  };
}
