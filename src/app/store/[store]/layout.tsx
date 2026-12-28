import type { Metadata } from "next";
import { headers } from "next/headers";
import { SectionView, themeStyle, visibleSections } from "@/components/sections";
import { PluginEmbeds } from "@/components/storefront/plugin-embeds";
import { getStorePlugins, pluginSettingsOf } from "@/lib/services";
import { on, safeLink, str } from "@/lib/plugins/registry";
import { resolveStore, sectionContext } from "@/lib/storefront";
import { ComingSoon } from "@/components/storefront/coming-soon";

export async function generateMetadata({ params }: { params: Promise<{ store: string }> }): Promise<Metadata> {
  const { store, open, preview } = await resolveStore((await params).store, { closedOk: true });
  if (!open || preview) return { title: open ? `Preview · ${store.name}` : `${store.name} · Opening soon`, robots: { index: false, follow: false } };
  const seo = await pluginSettingsOf(store, "seo-booster");     // SEO Booster plugin
  const suffix = seo ? str(seo, "titleSuffix") : "";
  const description = (seo && str(seo, "defaultDescription")) || `Shop ${store.name} online.`;
  const og = seo ? safeLink(str(seo, "ogImage")) : "";
  const handle = seo ? str(seo, "twitterHandle").replace(/[^A-Za-z0-9_@]/g, "") : "";
  const favicon = store.theme.brand?.faviconUrl;
  return {
    title: { default: store.name, template: suffix ? `%s ${suffix}` : `%s · ${store.name}` },
    description,
    ...(favicon ? { icons: { icon: favicon, apple: favicon } } : {}),
    ...(seo ? {
      openGraph: { siteName: store.name, type: "website", ...(og.startsWith("https://") ? { images: [og] } : {}) },
      twitter: { card: og ? "summary_large_image" : "summary", ...(handle ? { creator: handle.startsWith("@") ? handle : `@${handle}` } : {}) },
      ...(on(seo, "hideFromSearch") ? { robots: { index: false, follow: false } } : {}),
    } : {}),
  };
}

/**
 * Store chrome: the theme's announcement bar and header on top, footer at the
 * bottom, plus app embeds (e.g. WhatsApp button) and config-plugin output (banners, tracking scripts) on every page.
 */
export default async function StoreLayout({ children, params }: { children: React.ReactNode; params: Promise<{ store: string }> }) {
  const { store, base, open, preview } = await resolveStore((await params).store, { closedOk: true });
  if (!open) return <div style={themeStyle(store.theme.tokens)}><ComingSoon store={store} base={base} /></div>;
  const [ctx, plugins, h] = await Promise.all([sectionContext(store, base), getStorePlugins(store), headers()]);
  const nonce = h.get("x-nonce") ?? "";
  const sections = visibleSections(store.theme, store.installedApps);
  const top = sections.filter((s) => s.type === "announcement" || s.type === "header");
  const footer = sections.filter((s) => s.type === "footer");
  const embedWhatsApp = store.installedApps.includes("whatsapp-chat") && !sections.some((s) => s.type === "whatsapp-button");
  return (
    <div style={themeStyle(store.theme.tokens)} className="@container flex min-h-dvh flex-col">
      {preview && <p role="status" className="bg-ink px-4 py-2 text-center text-[13px] text-white">Preview: {store.name} is not open to shoppers yet. Launch it from your IND2B dashboard.</p>}
      <PluginEmbeds plugins={plugins} base={base} nonce={nonce} where="top" />
      {top.map((s) => <SectionView key={s.id} section={s} ctx={ctx} />)}
      <main className="flex-1">{children}</main>
      {footer.map((s) => <SectionView key={s.id} section={s} ctx={ctx} />)}
      {embedWhatsApp && <SectionView section={{ id: "embed-wa", type: "whatsapp-button", settings: {} }} ctx={ctx} />}
      <PluginEmbeds plugins={plugins} base={base} nonce={nonce} where="bottom" />
    </div>
  );
}
