import { MainCollection, SectionView, visibleSections } from "@/components/sections";
import { resolveStore, sectionContext } from "@/lib/storefront";
import { pageSections } from "@/lib/theme-content";

export default async function CollectionPage({ params, searchParams }: { params: Promise<{ store: string; handle: string }>; searchParams: Promise<{ q?: string; sort?: string }> }) {
  const [{ store: slug, handle }, { q = "", sort = "featured" }] = await Promise.all([params, searchParams]);
  const { store, base } = await resolveStore(slug);
  const ctx = await sectionContext(store, base);
  const sections = visibleSections({ ...store.theme, sections: pageSections(store.theme, "collection") }, store.installedApps);
  return (
    <>
      {sections.map((s) => s.type === "main-collection"
        ? <MainCollection key={s.id} settings={s.settings} ctx={ctx} handle={handle} q={q.slice(0, 80)} sort={sort} />
        : <SectionView key={s.id} section={s} ctx={ctx} />)}
    </>
  );
}
