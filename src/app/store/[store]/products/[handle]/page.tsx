import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProductByHandle, getStorePlugins, productReviews } from "@/lib/services";
import { Icon, Img } from "@/components/ui";
import { IMAGE_RATIO, SectionView, visibleSections } from "@/components/sections";
import { resolveStore, sectionContext } from "@/lib/storefront";
import { pageSections } from "@/lib/theme-content";
import { addToCart } from "@/actions/storefront";
import { BuyForm } from "@/components/storefront/buy-form";
import { ReviewsBlock } from "@/components/storefront/reviews-block";
import { on, str } from "@/lib/plugins/registry";

export async function generateMetadata({ params }: { params: Promise<{ store: string; handle: string }> }): Promise<Metadata> {
  const { store: s, handle } = await params;
  const { store, open } = await resolveStore(s, { closedOk: true });
  if (!open) return {};
  const p = await getProductByHandle(store.id, handle);
  if (!p) return {};
  const base: Metadata = { title: p.title, description: p.description.slice(0, 160) };
  // SEO Booster: share image and card for this product.
  if (!store.installedApps.includes("seo-booster")) return base;
  const image = p.images[0]?.url;
  return { ...base, openGraph: { title: p.title, description: p.description.slice(0, 160), type: "website", ...(image ? { images: [image] } : {}) }, twitter: { card: image ? "summary_large_image" : "summary" } };
}

const flag = (v: unknown) => v !== false && v !== "off" && v !== "false";

export default async function ProductPage({ params, searchParams }: { params: Promise<{ store: string; handle: string }>; searchParams: Promise<{ soldout?: string; review?: string }> }) {
  const [{ store: slug, handle }, { soldout, review }] = await Promise.all([params, searchParams]);
  const { store, base } = await resolveStore(slug);
  const product = await getProductByHandle(store.id, handle);
  if (!product || product.status !== "active") notFound();
  const b2b = store.installedApps.includes("b2b-wholesale");
  const [plugins, ctx] = await Promise.all([getStorePlugins(store), sectionContext(store, base)]);
  const reviewsPlugin = plugins.find((p) => p.app.id === "product-reviews");
  const reviews = reviewsPlugin ? await productReviews(store.id, product.id) : null;
  const tabs = plugins.filter((p) => p.app.kind === "config" && p.app.pluginType === "product-tab" && str(p.settings, "content"));
  const v = product.variants[0]!;
  const jsonLd = { "@context": "https://schema.org", "@type": "Product", name: product.title, description: product.description, sku: v.sku,
    ...(product.images.length ? { image: product.images.map((i) => i.url) } : {}),
    ...(reviews && reviews.count > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: reviews.average, reviewCount: reviews.count } } : {}),
    offers: { "@type": "Offer", priceCurrency: "INR", price: (v.pricePaise / 100).toFixed(2), availability: v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } };
  // "You may also like" style sections show other products, never this one.
  const others = { ...ctx, products: ctx.products.filter((p) => p.id !== product.id) };
  const sections = visibleSections({ ...store.theme, sections: pageSections(store.theme, "product") }, store.installedApps);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {sections.map((s) => {
        if (s.type !== "main-product") return <SectionView key={s.id} section={s} ctx={others} />;
        const ratio = IMAGE_RATIO[String(s.settings.imageRatio ?? "portrait")] ?? IMAGE_RATIO.portrait;
        return (
          <div key={s.id} className="grid gap-10 px-5 py-10 md:grid-cols-2 md:px-10">
            <div className="flex flex-col gap-3">
              <Img src={product.images[0]?.url} alt={product.images[0]?.alt || product.title} label={product.title} className={`${ratio} w-full normal-case tracking-normal`} eager />
              {flag(s.settings.showGallery) && product.images.length > 1 && (
                <div className="grid grid-cols-2 gap-3">{product.images.slice(1, 9).map((im) => <Img key={im.id} src={im.url} alt={im.alt || product.title} className="aspect-square w-full" />)}</div>
              )}
            </div>
            <div className="flex flex-col gap-6">
              {flag(s.settings.showBreadcrumbs) && <nav className="text-sm text-muted" aria-label="Breadcrumb"><a href={`${base}/`}>Home</a> / <a href={`${base}/collections/${product.collection}`}>{product.collection.replace(/-/g, " ")}</a></nav>}
              <h1 className="text-3xl font-semibold leading-tight md:text-4xl" style={{ fontFamily: "var(--store-font)" }}>{product.title}</h1>
              {reviews && reviews.count > 0 && <a href="#reviews" className="-mt-3 text-sm text-muted">★ {reviews.average} · {reviews.count} review{reviews.count === 1 ? "" : "s"}</a>}
              {soldout && <p role="alert" className="text-sm text-bad">That size just sold out.</p>}
              <BuyForm product={product} action={addToCart.bind(null, slug)} b2b={b2b} />
              <div className="flex flex-col gap-2 border-t border-line-soft pt-5 text-sm">
                <p className="whitespace-pre-line leading-relaxed">{product.description}</p>
                {flag(s.settings.showHighlights) && (
                  <ul className="mt-3 flex flex-col gap-2 text-muted">
                    <li className="flex items-center gap-2"><Icon name="truck" size={16} /> Free delivery above ₹{(store.settings.shipping.freeAbovePaise ?? 0) / 100 || "—"}</li>
                    {store.installedApps.includes("cod") && <li className="flex items-center gap-2"><Icon name="wallet" size={16} /> Cash on delivery available</li>}
                    {store.installedApps.includes("gst-invoice") && <li className="flex items-center gap-2"><Icon name="file" size={16} /> GST invoice with every order</li>}
                  </ul>
                )}
                {b2b && <a href={`${base}/#rfq`} className="mt-2 font-semibold" style={{ color: "var(--store-primary)" }}>Need a large quantity? Request a quote →</a>}
              </div>
              {tabs.length > 0 && (
                <div className="flex flex-col border-t border-line-soft">
                  {tabs.map((t) => (
                    <details key={t.app.id} data-plugin={t.app.id} open={on(t.settings, "openByDefault")} className="group border-b border-line-soft py-3 text-sm">
                      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">{str(t.settings, "title") || t.app.name}<span className="transition group-open:rotate-45" aria-hidden="true">+</span></summary>
                      <div className="mt-2 flex flex-col gap-2 leading-relaxed text-muted">{str(t.settings, "content").split(/\n{2,}/).map((para, i) => <p key={i} className="whitespace-pre-line">{para}</p>)}</div>
                    </details>
                  ))}
                </div>
              )}
            </div>
            {reviews && reviewsPlugin && <ReviewsBlock base={base} productId={product.id} data={reviews} notice={review} verifiedOnly={on(reviewsPlugin.settings, "verifiedOnly")} storeName={store.name} />}
          </div>
        );
      })}
    </>
  );
}
