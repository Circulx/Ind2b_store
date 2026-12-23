import { listCollections, listProducts } from "@/lib/services";
import type { SectionContext } from "@/components/sections";
import { Editor, type EditorView } from "@/components/dashboard/page-builder";
import { requireStore, storeUrl } from "@/lib/portals/merchant";
import { normalizeTokens } from "@/lib/theme-tokens";
import { PAGE_KINDS } from "@/lib/theme-content";

export const metadata = { title: "Customise store" };

export default async function EditorPage({ searchParams }: { searchParams: Promise<{ applied?: string; page?: string }> }) {
  const { applied, page } = await searchParams;
  const { store } = await requireStore();
  const [products, collections] = await Promise.all([listProducts(store.id, { activeOnly: true }), listCollections(store.id)]);
  const raw = store.draftTheme ?? store.theme;
  const ctx: SectionContext = {
    store: { id: store.id, name: store.name, slug: store.slug, settings: store.settings, installedApps: store.installedApps, logo: store.logo },
    products, collections, base: "", preview: true, cartCount: 2,
  };
  const customPages = raw.customPages ?? [];
  const view: EditorView = page === "chrome" || (PAGE_KINDS as string[]).includes(page ?? "") ? (page as EditorView)
    : page?.startsWith("custom:") && customPages.some((p) => `custom:${p.id}` === page) ? (page as EditorView)
      : "home";
  return (
    <Editor
      initial={{ sections: raw.sections, tokens: normalizeTokens(raw.tokens), pages: raw.pages ?? {}, customPages, brand: raw.brand ?? {} }}
      ctx={ctx}
      storeName={store.name}
      liveUrl={storeUrl(store)}
      publishedVersion={store.theme.version}
      hasDraft={Boolean(store.draftTheme)}
      appliedTemplate={applied ? store.templateId : undefined}
      storeInfo={{ name: store.name, settings: { email: store.settings.email, phone: store.settings.phone, address: store.settings.address, shipping: store.settings.shipping } }}
      initialView={view}
      startAdding={page === "new"}
    />
  );
}
