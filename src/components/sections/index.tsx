import type { ComponentProps, CSSProperties, ReactNode } from "react";
import type { Collection, Product, Section, SectionType, Store, Theme, ThemeTokens } from "@/lib/types";
import { normalizeTokens } from "@/lib/theme-tokens";
import { MAIN_DEFAULTS, cleanImage, cleanLink, isExternal, readList } from "@/lib/theme-content";
import { Icon, Img, formatINR, type IconName } from "@/components/ui";

export { normalizeTokens } from "@/lib/theme-tokens";

/**
 * Storefront sections — the building blocks of every template.
 * The SAME components render the live store and the page-builder preview.
 *
 * Responsive rules use CONTAINER queries (@3xl:), not viewport breakpoints.
 * Section authors: no hooks, no data fetching; colours only via --store-* vars.
 */

export type SectionContext = {
  store: Pick<Store, "id" | "name" | "slug" | "settings" | "installedApps" | "logo">;
  products: Product[];
  collections: Collection[];
  /** Prefix for links: "" on name.ind2b.com or a custom domain, "/name" on the local dev host. */
  base: string;
  /** Page-builder preview: forms and links are inert. */
  preview?: boolean;
  /** Current cart size for the header badge. */
  cartCount?: number;
};

type Props = { settings: Section["settings"]; ctx: SectionContext };
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const num = (v: unknown, d: number) => (typeof v === "number" ? v : Number(v) || d);
const primaryBtn: CSSProperties = { background: "var(--store-primary)", color: "var(--store-on-primary)", borderRadius: "var(--store-radius)" };
const accentBtn: CSSProperties = { background: "var(--store-accent)", color: "var(--store-on-accent)", borderRadius: "var(--store-radius)" };
const heading: CSSProperties = { fontFamily: "var(--store-font)", color: "var(--store-text)" };
const surfaceCard = (extra?: CSSProperties): CSSProperties => ({
  background: "var(--store-surface)", color: "var(--store-text)", borderRadius: "var(--store-radius)",
  border: "var(--store-card-border)", boxShadow: "var(--store-card-shadow)", ...extra,
});
const href = (ctx: SectionContext, path: string) => (ctx.preview ? undefined : `${ctx.base}${path}`);
/** A merchant-entered link (path, #anchor, https, mailto, tel); unsafe or empty links use `fallback`. */
const go = (ctx: SectionContext, raw: unknown, fallback = "/collections/all") => {
  const link = cleanLink(raw) || fallback;
  return isExternal(link) ? (ctx.preview ? undefined : link) : href(ctx, link);
};
const rows = (settings: Section["settings"], key: string) => readList(settings[key], key).filter((r) => r.some((c) => c.trim()));
const flag = (v: unknown, d = true) => (typeof v === "boolean" ? v : v === "on" || v === "true" ? true : v === "off" || v === "false" ? false : d);

function A({ ctx, href: to, ...rest }: { ctx: SectionContext } & ComponentProps<"a">) {
  if (ctx.preview) { const { target: _t, rel: _r, ...span } = rest; return <span {...(span as ComponentProps<"span">)} />; }
  const ext = to && /^https?:/i.test(to);
  return <a href={to} {...(ext ? { target: "_blank", rel: "noopener" } : {})} {...rest} />;
}

const TRUST_ICONS: Record<string, IconName> = {
  truck: "truck", shipping: "truck", shield: "shield", secure: "lock", lock: "lock",
  return: "undo", returns: "undo", undo: "undo", check: "check", star: "star", support: "chat", chat: "chat", pin: "pin", tag: "tag",
};

/* ------------------------------------------------------------------ product card */
export function ProductCard({ product, ctx, style = "standard" }: {
  product: Product; ctx: SectionContext; style?: "standard" | "compact" | "detailed" | "bordered";
}) {
  const v = product.variants[0];
  if (!v) return null;
  const off = v.compareAtPaise && v.compareAtPaise > v.pricePaise ? Math.round(((v.compareAtPaise - v.pricePaise) / v.compareAtPaise) * 100) : 0;
  const soldOut = product.variants.every((x) => x.stock <= 0);
  const bordered = style === "bordered" || style === "detailed";
  const compact = style === "compact";
  return (
    <A ctx={ctx} href={href(ctx, `/products/${product.handle}`)}
      className={`group flex flex-col ${compact ? "gap-1.5" : "gap-2.5"} ${bordered ? "overflow-hidden p-2" : ""}`}
      style={bordered ? surfaceCard() : undefined}>
      <div className="relative overflow-hidden" style={{ borderRadius: "var(--store-radius)" }}>
        <Img src={product.images[0]?.url} alt={product.images[0]?.alt || product.title} label={product.title}
          className={`${compact ? "aspect-square" : "aspect-[4/5]"} w-full rounded-none text-center normal-case tracking-normal transition-transform group-hover:scale-[1.02]`} />
        {off > 0 && <span className="absolute left-2 top-2 px-2 py-0.5 text-xs font-semibold" style={accentBtn}>{off}% off</span>}
        {soldOut && <span className="absolute right-2 top-2 bg-white/90 px-2 py-0.5 text-xs font-semibold text-ink">Sold out</span>}
      </div>
      <div className={compact ? "text-[13px] leading-snug" : "text-[15px] leading-snug"} style={{ color: "var(--store-text)" }}>{product.title}</div>
      {style === "detailed" && product.description && (
        <p className="line-clamp-2 text-xs" style={{ color: "var(--store-muted)" }}>{product.description}</p>
      )}
      <div className="flex items-baseline gap-2 text-sm">
        <span className="font-semibold" style={{ color: "var(--store-text)" }}>{formatINR(v.pricePaise)}</span>
        {off > 0 && <span className="line-through" style={{ color: "var(--store-muted)" }}>{formatINR(v.compareAtPaise!)}</span>}
      </div>
    </A>
  );
}

/* ------------------------------------------------------------------ chrome */
function Announcement({ settings, ctx }: Props) {
  const link = str(settings.link);
  const cta = str(settings.cta);
  const inner = (
    <>
      <span>{str(settings.text)}</span>
      {cta && <span className="ml-2 font-semibold underline-offset-2 hover:underline">{cta}</span>}
    </>
  );
  return (
    <div className="px-4 py-2 text-center text-[13px]" style={{ background: "var(--store-primary)", color: "var(--store-on-primary)" }}>
      {cleanLink(link) ? <A ctx={ctx} href={go(ctx, link, "/")} className="inline-flex flex-wrap items-center justify-center gap-1">{inner}</A> : inner}
    </div>
  );
}

const LOGO_HEIGHT: Record<string, string> = { sm: "h-8", md: "h-10", lg: "h-14" };

function Header({ settings, ctx }: Props) {
  const menu = rows(settings, "menu").map(([label = "", link = ""], i) => ({
    label, link: cleanLink(link) || (i === 0 ? "/collections/all" : `/#${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`),
  }));
  const centred = str(settings.align) === "center";
  const logo = (
    <A ctx={ctx} href={href(ctx, "/") ?? undefined} className="flex shrink-0 items-center gap-3 text-xl font-bold tracking-tight" style={heading}>
      {ctx.store.logo?.url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={ctx.store.logo.url} alt={ctx.store.name} className={`${LOGO_HEIGHT[str(settings.logoSize, "md")] ?? "h-10"} w-auto max-w-[220px] object-contain`} />
        : ctx.store.name}
    </A>
  );
  const nav = (
    <nav className="hidden flex-wrap gap-6 text-sm @3xl:flex" aria-label="Store">
      {menu.map((m) => <A ctx={ctx} key={`${m.label}-${m.link}`} href={go(ctx, m.link)} style={{ color: "var(--store-text)" }}>{m.label}</A>)}
    </nav>
  );
  const icons = (
    <div className="flex items-center gap-5">
      {flag(settings.showSearch) && <A ctx={ctx} href={href(ctx, "/collections/all")} aria-label="Search" style={{ color: "var(--store-text)" }}><Icon name="search" size={20} /></A>}
      {flag(settings.showAccount) && <A ctx={ctx} href={href(ctx, "/account")} aria-label="Your account" style={{ color: "var(--store-text)" }}><Icon name="user" size={21} /></A>}
      <A ctx={ctx} href={href(ctx, "/cart")} aria-label={`Cart, ${ctx.cartCount ?? 0} items`} className="relative" style={{ color: "var(--store-text)" }}>
        <Icon name="cart" size={22} />
        {!!ctx.cartCount && <span className="absolute -right-2 -top-2 flex size-[18px] items-center justify-center rounded-full text-[10px] font-semibold" style={accentBtn}>{ctx.cartCount}</span>}
      </A>
    </div>
  );
  const bar = { borderColor: "var(--store-border)", background: "var(--store-bg)" };
  const mobileMenu = menu.length > 0 && (
    <details className="group @3xl:hidden">
      <summary aria-label="Menu" className="flex size-9 cursor-pointer list-none items-center justify-center [&::-webkit-details-marker]:hidden" style={{ color: "var(--store-text)" }}>
        <Icon name="menu" size={22} />
      </summary>
      <nav aria-label="Store menu" className="absolute inset-x-0 top-full z-40 flex flex-col border-b px-5 py-2 shadow-lg" style={bar}>
        {menu.map((m) => <A ctx={ctx} key={`${m.label}-${m.link}`} href={go(ctx, m.link)} className="py-3 text-base" style={{ color: "var(--store-text)" }}>{m.label}</A>)}
      </nav>
    </details>
  );
  const sticky = flag(settings.sticky, false) && !ctx.preview ? "sticky top-0 z-30" : "relative";
  if (centred) {
    return (
      <header className={`flex flex-col items-center gap-3 border-b px-5 py-4 @3xl:px-10 ${sticky}`} style={bar}>
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center"><div>{mobileMenu}</div>{logo}<div className="flex justify-end">{icons}</div></div>
        {nav}
      </header>
    );
  }
  return (
    <header className={`flex min-h-[72px] items-center gap-3 border-b px-5 @3xl:gap-8 @3xl:px-10 ${sticky}`} style={bar}>
      {mobileMenu}{logo}{nav}<div className="flex-1" />{icons}
    </header>
  );
}

function Hero({ settings, ctx }: Props) {
  const layout = str(settings.layout, "split");
  const text = (
    <div className={`flex flex-col gap-5 ${layout === "centered" ? "items-center text-center" : ""}`}>
      <h1 className="max-w-2xl text-4xl font-bold leading-[1.08] @3xl:text-[52px]" style={{ ...heading, color: layout === "full" ? "#fff" : "var(--store-text)" }}>{str(settings.heading)}</h1>
      <p className="max-w-xl text-[17px]" style={{ color: layout === "full" ? "rgba(255,255,255,.85)" : "var(--store-muted)" }}>{str(settings.subheading)}</p>
      <A ctx={ctx} href={go(ctx, settings.link, ctx.store.installedApps.includes("b2b-wholesale") && /quote/i.test(str(settings.cta)) ? "/#rfq" : "/collections/all")} className="inline-flex h-12 items-center self-start px-7 font-semibold" style={{ ...primaryBtn, alignSelf: layout === "centered" ? "center" : "flex-start" }}>{str(settings.cta, "Shop now")}</A>
    </div>
  );
  if (layout === "full") {
    return (
      <section className="relative isolate flex min-h-[460px] items-end overflow-hidden px-5 py-14 @3xl:px-10" style={{ background: "var(--store-primary)" }}>
        {str(settings.imageUrl)
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={str(settings.imageUrl)} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
          : <span className="absolute right-6 top-6 font-mono text-[11px] uppercase tracking-wider text-white/60">{str(settings.image, "Image")}</span>}
        <span className="absolute inset-0 -z-10" style={{ background: "linear-gradient(0deg, rgba(0,0,0,.6), rgba(0,0,0,.1))" }} aria-hidden="true" />
        {text}
      </section>
    );
  }
  if (layout === "centered") return <section className="px-5 py-20 @3xl:px-10" style={{ background: "color-mix(in srgb, var(--store-primary) 8%, var(--store-bg))" }}>{text}</section>;
  return (
    <section className="grid items-center gap-8 px-5 py-12 @3xl:grid-cols-2 @3xl:px-10 @3xl:py-16">
      {text}
      <Img src={str(settings.imageUrl) || undefined} alt={str(settings.heading)} label={str(settings.image, "Hero image")} className="aspect-[4/3] w-full" eager />
    </section>
  );
}

function FeaturedProducts({ settings, ctx }: Props) {
  const handle = str(settings.collection, "all");
  const pool = handle === "all" || !handle
    ? ctx.products
    : ctx.products.filter((p) => p.collection === handle || p.tags.includes(handle));
  const items = pool.slice(0, num(settings.count, 8));
  const cardStyle = str(settings.cardStyle, "standard") as "standard" | "compact" | "detailed" | "bordered";
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10" id="shop">
      <div className="flex items-baseline justify-between"><h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "Featured")}</h2><A ctx={ctx} href={href(ctx, "/collections/all")} className="text-sm font-semibold" style={{ color: "var(--store-primary)" }}>View all</A></div>
      {items.length === 0 ? <p style={{ color: "var(--store-muted)" }}>Products you add in the dashboard appear here.</p> : (
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 @3xl:grid-cols-4">{items.map((p) => <ProductCard key={p.id} product={p} ctx={ctx} style={cardStyle} />)}</div>
      )}
    </section>
  );
}

function CollectionList({ settings, ctx }: Props) {
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10">
      <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "Shop by collection")}</h2>
      <div className="grid grid-cols-2 gap-5 @3xl:grid-cols-4">
        {(ctx.collections.length ? ctx.collections : [{ handle: "all", title: "All products" }]).map((c) => (
          <A ctx={ctx} key={c.handle} href={href(ctx, `/collections/${c.handle}`)} className="flex flex-col gap-2.5">
            <Img src={ctx.products.find((p) => p.collection === c.handle && p.images[0])?.images[0]?.url} alt={c.title} label={c.title} className="aspect-square w-full" />
            <span className="font-semibold" style={{ color: "var(--store-text)" }}>{c.title} →</span>
          </A>
        ))}
      </div>
    </section>
  );
}

function ImageWithText({ settings }: Props) {
  const left = str(settings.imageSide, "left") === "left";
  return (
    <section className="grid items-center gap-10 px-5 py-12 @3xl:grid-cols-2 @3xl:px-10" id="about">
      <Img src={str(settings.imageUrl) || undefined} alt={str(settings.heading)} label="Image" className={`aspect-[4/3] w-full ${left ? "" : "@3xl:order-2"}`} />
      <div className="flex flex-col gap-4"><h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading)}</h2><p className="text-[16px] leading-relaxed" style={{ color: "var(--store-muted)" }}>{str(settings.body)}</p></div>
    </section>
  );
}

function RichText({ settings }: Props) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-5 py-14 text-center">
      <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading)}</h2>
      <p className="text-[16px] leading-relaxed" style={{ color: "var(--store-muted)" }}>{str(settings.body)}</p>
    </section>
  );
}

function Testimonials({ settings }: Props) {
  const items = rows(settings, "items");
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10" style={{ background: "color-mix(in srgb, var(--store-primary) 6%, var(--store-bg))" }}>
      <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "What customers say")}</h2>
      <div className="grid gap-5 @3xl:grid-cols-3">
        {items.map(([q, who], i) => (
          <figure key={`${q}-${i}`} className="flex flex-col gap-3 p-6" style={surfaceCard()}>
            <div className="flex gap-0.5" style={{ color: "var(--store-accent)" }} aria-label="5 out of 5">{[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="star" size={15} fill="currentColor" />)}</div>
            <blockquote className="text-[15px]">“{q}”</blockquote>
            <figcaption className="text-sm" style={{ color: "var(--store-muted)" }}>{who}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Newsletter({ settings, ctx }: Props) {
  return (
    <section className="flex flex-col items-center gap-4 px-5 py-14 text-center" style={{ background: "var(--store-primary)", color: "var(--store-on-primary)" }}>
      <h2 className="text-[28px] font-semibold" style={{ fontFamily: "var(--store-font)", color: "var(--store-on-primary)" }}>{str(settings.heading)}</h2>
      <p className="opacity-85">{str(settings.body)}</p>
      <form className="flex w-full max-w-md gap-2" action={ctx.preview ? undefined : `${ctx.base}/api/subscribe`} method="post">
        <label htmlFor="nl-email" className="sr-only">Email</label>
        <input id="nl-email" name="email" type="email" required placeholder="you@example.com" className="h-12 flex-1 bg-white px-4 text-ink" style={{ borderRadius: "var(--store-radius)" }} />
        <button disabled={ctx.preview} className="h-12 px-5 font-semibold" style={accentBtn}>Subscribe</button>
      </form>
    </section>
  );
}

export const SOCIAL_KEYS = [["instagram", "Instagram"], ["facebook", "Facebook"], ["youtube", "YouTube"], ["x", "X"], ["linkedin", "LinkedIn"]] as const;

function Footer({ settings, ctx }: Props) {
  const help = readList(settings.links ?? "Shipping & delivery|/pages/shipping;Returns & refunds|/pages/returns;Privacy policy|/pages/privacy", "links")
    .filter((r) => r[0]?.trim()).map(([label = "", path = ""]) => ({ label, path: cleanLink(path) }));
  const extra = rows(settings, "columns").map(([title = "", body = ""]) => ({ title, body })).filter((c) => c.title);
  const social = SOCIAL_KEYS.map(([k, label]) => ({ label, url: cleanLink(settings[k]) })).filter((s) => /^https:\/\//i.test(s.url));
  const contact = flag(settings.showContact);
  const cols = 1 + (help.length ? 1 : 0) + (contact ? 1 : 0) + extra.length;
  return (
    <footer className="flex flex-col gap-6 px-5 py-10 text-sm @3xl:px-10" style={{ background: "color-mix(in srgb, var(--store-text) 94%, #000)", color: "rgba(255,255,255,.8)" }} id="contact">
      <div className={`grid gap-6 ${cols >= 4 ? "@3xl:grid-cols-4" : cols === 3 ? "@3xl:grid-cols-3" : "@3xl:grid-cols-2"}`}>
        <div className="flex flex-col gap-2">
          <b className="text-base text-white">{ctx.store.name}</b><span className="whitespace-pre-line">{str(settings.text)}</span>
          {social.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" aria-label="Follow us">
              {social.map((s) => <A ctx={ctx} key={s.label} href={ctx.preview ? undefined : s.url} className="rounded-full border border-white/25 px-3 py-1 text-xs text-white/85 hover:text-white">{s.label}</A>)}
            </div>
          )}
        </div>
        {help.length > 0 && (
          <div className="flex flex-col gap-2">
            <b className="text-white">{str(settings.linksHeading, "Help")}</b>
            {help.map((l, i) => l.path
              ? <A ctx={ctx} key={`${l.label}-${i}`} href={go(ctx, l.path, "/")} className="text-white/80 hover:text-white">{l.label}</A>
              : <span key={`${l.label}-${i}`}>{l.label}</span>)}
          </div>
        )}
        {contact && <div className="flex flex-col gap-2"><b className="text-white">Contact</b><span>{ctx.store.settings.email}</span><span>{ctx.store.settings.phone}</span>{ctx.store.settings.gstin && <span>GSTIN {ctx.store.settings.gstin}</span>}</div>}
        {extra.map((c, i) => <div key={`${c.title}-${i}`} className="flex flex-col gap-2"><b className="text-white">{c.title}</b><span className="whitespace-pre-line">{c.body}</span></div>)}
      </div>
      <div className="flex flex-wrap justify-between gap-2 border-t border-white/15 pt-4 text-xs text-white/60">
        <span>© {ctx.store.name}</span>
        <A ctx={ctx} href="https://ind2b.com" className="text-white/60">Powered by <b className="text-white">IND2B</b></A>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ new ecommerce sections */
function Slideshow({ settings, ctx }: Props) {
  const slides = readList(settings.slides ?? "Summer edit|Fresh arrivals for the season|Shop now|Slide 1;Festive picks|Handpicked for celebrations|Explore|Slide 2", "slides").filter((r) => r.some(Boolean));
  return (
    <section className="flex flex-col gap-4 px-5 py-8 @3xl:px-10" aria-label="Slideshow">
      <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
        {slides.map(([title = "", sub = "", cta = "", image = "", link = ""], i) => {
          const img = cleanImage(image);
          return (
            <article key={`${title}-${i}`} className="relative isolate flex min-h-[280px] w-[85%] shrink-0 snap-center flex-col justify-end overflow-hidden p-6 @3xl:min-h-[360px] @3xl:w-[70%]"
              style={{ ...surfaceCard(), background: "color-mix(in srgb, var(--store-primary) 88%, #000)", color: img ? "#fff" : "var(--store-on-primary)" }}>
              {img ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img} alt="" className="absolute inset-0 -z-10 size-full object-cover" loading={i === 0 ? "eager" : "lazy"} />
                  <span className="absolute inset-0 -z-10" style={{ background: "linear-gradient(0deg, rgba(0,0,0,.6), rgba(0,0,0,.05))" }} aria-hidden="true" />
                </>
              ) : <span className="absolute right-4 top-4 font-mono text-[11px] uppercase tracking-wider opacity-60">{image || `Slide ${i + 1}`}</span>}
              <h2 className="text-2xl font-semibold @3xl:text-3xl" style={{ fontFamily: "var(--store-font)" }}>{title}</h2>
              {sub && <p className="mt-2 max-w-md opacity-90">{sub}</p>}
              {cta && <A ctx={ctx} href={go(ctx, link)} className="mt-4 inline-flex h-11 w-fit items-center px-5 font-semibold" style={accentBtn}>{cta}</A>}
            </article>
          );
        })}
      </div>
      {str(settings.autoplay) === "on" && <p className="text-center text-xs" style={{ color: "var(--store-muted)" }}>Autoplay-ready slideshow</p>}
    </section>
  );
}

function PromoCards({ settings, ctx }: Props) {
  const cards = readList(settings.cards ?? "New arrivals|Just landed this week|Shop new;Bestsellers|Customer favourites|Shop best;Sale|Limited-time deals|View offers", "cards").filter((r) => r[0]?.trim());
  const cols = Math.min(4, Math.max(2, num(settings.columns, 3)));
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10">
      {str(settings.heading) && <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading)}</h2>}
      <div className={`grid gap-4 ${cols <= 2 ? "@3xl:grid-cols-2" : cols >= 4 ? "@3xl:grid-cols-4" : "@3xl:grid-cols-3"}`}>
        {cards.map(([title, body, cta, link], i) => {
          return (
            <article key={`${title}-${i}`} className="flex flex-col gap-3 p-6" style={surfaceCard()}>
              <h3 className="text-lg font-semibold" style={heading}>{title}</h3>
              {body && <p className="text-sm" style={{ color: "var(--store-muted)" }}>{body}</p>}
              {cta && <A ctx={ctx} href={go(ctx, link)} className="text-sm font-semibold" style={{ color: "var(--store-primary)" }}>{cta} →</A>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function TrustBadges({ settings }: Props) {
  const items = readList(settings.items ?? "truck|Free shipping|On orders above ₹999;shield|Secure checkout|UPI, cards & COD;undo|Easy returns|7-day hassle-free returns;chat|Support|We are here to help", "items").filter((r) => r[1]?.trim());
  return (
    <section className="grid gap-4 px-5 py-10 @3xl:grid-cols-4 @3xl:px-10" style={{ borderColor: "var(--store-border)", borderTopWidth: 1, borderBottomWidth: 1, borderStyle: "solid" }}>
      {items.map(([icon, title, body], i) => {
        const name = TRUST_ICONS[(icon || "").toLowerCase()] ?? "check";
        return (
          <div key={`${title}-${i}`} className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center" style={{ ...surfaceCard({ padding: 0 }), color: "var(--store-primary)" }}><Icon name={name} size={18} /></span>
            <div><div className="font-semibold" style={{ color: "var(--store-text)" }}>{title}</div>{body && <p className="text-sm" style={{ color: "var(--store-muted)" }}>{body}</p>}</div>
          </div>
        );
      })}
    </section>
  );
}

function Countdown({ settings, ctx }: Props) {
  const raw = str(settings.endsAt, "48");
  const end = /^\d+(\.\d+)?$/.test(raw)
    ? new Date(Date.now() + Number(raw) * 3600_000)
    : new Date(raw);
  const valid = !Number.isNaN(end.getTime());
  const label = valid ? end.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Soon";
  return (
    <section className="flex flex-col items-center gap-4 px-5 py-12 text-center @3xl:px-10" style={{ background: "color-mix(in srgb, var(--store-accent) 12%, var(--store-bg))" }}>
      <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "Sale ends soon")}</h2>
      <p className="text-sm" style={{ color: "var(--store-muted)" }}>Offer ends {label}</p>
      <div className="flex gap-3 font-mono text-2xl font-semibold" style={{ color: "var(--store-text)" }} aria-hidden="true">
        {["Days", "Hrs", "Min"].map((u) => (
          <div key={u} className="flex min-w-[72px] flex-col items-center gap-1 rounded-lg px-3 py-2" style={surfaceCard()}>
            <span>--</span><span className="text-[11px] font-sans font-medium" style={{ color: "var(--store-muted)" }}>{u}</span>
          </div>
        ))}
      </div>
      <A ctx={ctx} href={go(ctx, settings.link)} className="inline-flex h-11 items-center px-6 font-semibold" style={primaryBtn}>{str(settings.cta, "Shop the sale")}</A>
    </section>
  );
}

function Faq({ settings }: Props) {
  const items = readList(settings.items ?? "How long does shipping take?|3–5 business days across India.;What is your return policy?|Unused items can be returned within 7 days.;Do you offer COD?|Yes, cash on delivery is available on most orders.", "items").filter((r) => r[0]?.trim());
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 px-5 py-12 @3xl:px-10" id="faq">
      <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "FAQs")}</h2>
      <div className="flex flex-col gap-2">
        {items.map(([q, a], i) => {
          return (
            <details key={`${q}-${i}`} className="group p-4" style={surfaceCard()}>
              <summary className="cursor-pointer list-none font-semibold" style={{ color: "var(--store-text)" }}>{q}</summary>
              {a && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed" style={{ color: "var(--store-muted)" }}>{a}</p>}
            </details>
          );
        })}
      </div>
    </section>
  );
}

function LogoCloud({ settings }: Props) {
  const logos = namedImages(settings.logos ?? "Brand One;Brand Two;Brand Three;Brand Four;Brand Five", "logos");
  return (
    <section className="flex flex-col items-center gap-6 px-5 py-12 @3xl:px-10">
      {str(settings.heading) && <h2 className="text-center text-sm font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--store-muted)" }}>{str(settings.heading)}</h2>}
      <div className="flex flex-wrap items-center justify-center gap-6 @3xl:gap-10">
        {logos.map((l, i) => (
          l.img
            // eslint-disable-next-line @next/next/no-img-element
            ? <img key={`${l.img}-${i}`} src={l.img} alt={l.name} className="h-8 w-auto max-w-[120px] object-contain opacity-70" />
            : <span key={`${l.name}-${i}`} className="rounded-md px-4 py-2 text-sm font-semibold" style={surfaceCard({ color: "var(--store-muted)" })}>{l.name}</span>
        ))}
      </div>
    </section>
  );
}

/** Logo / gallery rows: [name, image] (or one cell that is either a name or an image URL in older themes). */
function namedImages(raw: unknown, key: string) {
  return readList(raw, key).map(([a = "", b = ""]) => {
    const img = cleanImage(b) || cleanImage(a);
    return { name: cleanImage(a) ? "" : a, img };
  }).filter((x) => x.name || x.img);
}

function MultiColumn({ settings }: Props) {
  const cols = readList(settings.columns ?? "Quality|Materials chosen with care.;Speed|Dispatched in 24–48 hours.;Care|Friendly support when you need it.", "columns").filter((r) => r[0]?.trim());
  const n = Math.min(4, Math.max(2, num(settings.count, cols.length || 3)));
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10">
      {str(settings.heading) && <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading)}</h2>}
      <div className={`grid gap-6 ${n <= 2 ? "@3xl:grid-cols-2" : n >= 4 ? "@3xl:grid-cols-4" : "@3xl:grid-cols-3"}`}>
        {cols.slice(0, n).map(([title, body], i) => {
          return (
            <div key={`${title}-${i}`} className="flex flex-col gap-2">
              <h3 className="text-lg font-semibold" style={heading}>{title}</h3>
              {body && <p className="whitespace-pre-line text-sm leading-relaxed" style={{ color: "var(--store-muted)" }}>{body}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Video({ settings }: Props) {
  const url = str(settings.videoUrl);
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([A-Za-z0-9_-]{6,})/);
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  const embed = yt ? `https://www.youtube.com/embed/${yt[1]}` : vimeo ? `https://player.vimeo.com/video/${vimeo[1]}` : "";
  return (
    <section className="flex flex-col gap-4 px-5 py-12 @3xl:px-10">
      {str(settings.heading) && <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading)}</h2>}
      <div className="aspect-video w-full overflow-hidden" style={surfaceCard({ padding: 0 })}>
        {embed ? (
          <iframe title={str(settings.heading, "Video")} src={embed} className="size-full border-0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
        ) : url.endsWith(".mp4") ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video controls className="size-full object-cover" poster={str(settings.poster) || undefined} src={url} />
        ) : (
          <div className="flex size-full items-center justify-center text-sm" style={{ color: "var(--store-muted)" }}>{str(settings.poster, "Add a YouTube, Vimeo, or MP4 URL")}</div>
        )}
      </div>
    </section>
  );
}

function ContactForm({ settings, ctx }: Props) {
  return (
    <section className="mx-auto grid max-w-4xl gap-8 px-5 py-12 @3xl:grid-cols-2 @3xl:px-10" id="contact-form">
      <div className="flex flex-col gap-3">
        <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "Contact us")}</h2>
        <p style={{ color: "var(--store-muted)" }}>{str(settings.body, "Questions about an order or product? Send us a message.")}</p>
        <p className="text-sm" style={{ color: "var(--store-muted)" }}>{ctx.store.settings.email}{ctx.store.settings.phone ? ` · ${ctx.store.settings.phone}` : ""}</p>
      </div>
      <form className="flex flex-col gap-3 p-6" style={surfaceCard()} action={ctx.preview ? undefined : `${ctx.base}/api/contact`} method="post">
        <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Name</span><input name="name" required className="h-11 border px-3" style={{ borderColor: "var(--store-border)", borderRadius: "var(--store-radius)" }} /></label>
        <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Email</span><input name="email" type="email" required className="h-11 border px-3" style={{ borderColor: "var(--store-border)", borderRadius: "var(--store-radius)" }} /></label>
        <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Message</span><textarea name="message" required rows={4} className="border px-3 py-2" style={{ borderColor: "var(--store-border)", borderRadius: "var(--store-radius)" }} /></label>
        <button disabled={ctx.preview} className="h-11 font-semibold" style={primaryBtn}>Send message</button>
      </form>
    </section>
  );
}

function MapSection({ settings }: Props) {
  const raw = str(settings.embedUrl).trim();
  const embed = /^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed\?[^\s"'<>]+$/i.test(raw) ? raw : "";
  return (
    <section className="flex flex-col gap-4 px-5 py-12 @3xl:px-10">
      <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "Visit us")}</h2>
      {str(settings.address) && <p className="flex items-start gap-2 text-sm" style={{ color: "var(--store-muted)" }}><Icon name="pin" size={16} />{str(settings.address)}</p>}
      <div className="aspect-[21/9] w-full overflow-hidden" style={surfaceCard({ padding: 0 })}>
        {embed ? (
          <iframe title="Store location" src={embed} className="size-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
        ) : (
          <div className="flex size-full items-center justify-center gap-2 text-sm" style={{ color: "var(--store-muted)" }}><Icon name="pin" size={18} />{str(settings.address, "Add an address or map embed URL")}</div>
        )}
      </div>
    </section>
  );
}

function CtaBanner({ settings, ctx }: Props) {
  return (
    <section className="flex flex-col items-start gap-4 px-5 py-14 @3xl:flex-row @3xl:items-center @3xl:justify-between @3xl:px-10" style={{ background: "var(--store-primary)", color: "var(--store-on-primary)" }}>
      <div className="flex max-w-2xl flex-col gap-2">
        <h2 className="text-[28px] font-semibold" style={{ fontFamily: "var(--store-font)" }}>{str(settings.heading, "Ready to shop?")}</h2>
        {str(settings.body) && <p className="opacity-90">{str(settings.body)}</p>}
      </div>
      <A ctx={ctx} href={go(ctx, settings.link)} className="inline-flex h-12 shrink-0 items-center px-7 font-semibold" style={accentBtn}>{str(settings.cta, "Shop now")}</A>
    </section>
  );
}

function Stats({ settings }: Props) {
  const items = readList(settings.items ?? "10k+|Happy customers;50+|Cities served;4.8★|Average rating;24h|Dispatch time", "items").filter((r) => r[0]?.trim());
  return (
    <section className="grid gap-6 px-5 py-12 text-center @3xl:grid-cols-4 @3xl:px-10" style={{ background: "color-mix(in srgb, var(--store-primary) 6%, var(--store-bg))" }}>
      {items.map(([value, label], i) => {
        return (
          <div key={`${value}-${i}`} className="flex flex-col gap-1">
            <div className="text-3xl font-bold" style={heading}>{value}</div>
            <div className="text-sm" style={{ color: "var(--store-muted)" }}>{label}</div>
          </div>
        );
      })}
    </section>
  );
}

function Gallery({ settings }: Props) {
  const images = namedImages(settings.images ?? "Look 1;Look 2;Look 3;Look 4;Look 5;Look 6", "images");
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10">
      {str(settings.heading) && <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading)}</h2>}
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-3">
        {images.map((im, i) => (
          im.img
            // eslint-disable-next-line @next/next/no-img-element
            ? <img key={`${im.img}-${i}`} src={im.img} alt={im.name} loading="lazy" className="aspect-square w-full object-cover" style={{ borderRadius: "var(--store-radius)" }} />
            : <Img key={`${im.name}-${i}`} label={im.name} className="aspect-square w-full" />
        ))}
      </div>
    </section>
  );
}

function ShippingBanner({ settings }: Props) {
  const tone = str(settings.tone, "soft");
  const style: CSSProperties = tone === "primary"
    ? { background: "var(--store-primary)", color: "var(--store-on-primary)" }
    : tone === "accent"
      ? { background: "var(--store-accent)", color: "var(--store-on-accent)" }
      : { background: "color-mix(in srgb, var(--store-primary) 10%, var(--store-bg))", color: "var(--store-text)" };
  return (
    <div className="flex items-center justify-center gap-2 px-5 py-3 text-center text-sm font-medium" style={style}>
      <Icon name="truck" size={16} />
      <span>{str(settings.text, "Free shipping on orders above ₹999 · Easy 7-day returns")}</span>
    </div>
  );
}

function Spacer({ settings }: Props) {
  const size = str(settings.size, "md");
  const h = size === "sm" ? 24 : size === "lg" ? 80 : 48;
  return <div aria-hidden="true" style={{ height: h }} />;
}

function PageText({ settings }: Props) {
  const paras = str(settings.body).split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const centred = str(settings.align) === "center";
  return (
    <section className={`mx-auto flex max-w-3xl flex-col gap-4 px-5 py-12 ${centred ? "items-center text-center" : ""}`}>
      {str(settings.heading) && <h1 className="text-3xl font-semibold @3xl:text-4xl" style={heading}>{str(settings.heading)}</h1>}
      {paras.map((p, i) => <p key={i} className="whitespace-pre-line text-[16px] leading-relaxed" style={{ color: "var(--store-text)" }}>{p}</p>)}
    </section>
  );
}

/* ---------------- core blocks of the product, collection and cart pages */
export const IMAGE_RATIO: Record<string, string> = { portrait: "aspect-[4/5]", square: "aspect-square", landscape: "aspect-[4/3]" };
const fieldStyle: CSSProperties = { borderColor: "var(--store-border)", borderRadius: "var(--store-radius)", background: "var(--store-surface)", color: "var(--store-text)" };

/** Editor preview of the product page core; the live page renders the real one (src/app/store/[store]/products/[handle]). */
function MainProduct({ settings, ctx }: Props) {
  const p = ctx.products[0];
  const v = p?.variants[0];
  const ratio = IMAGE_RATIO[str(settings.imageRatio, "portrait")] ?? IMAGE_RATIO.portrait;
  return (
    <div className="grid gap-10 px-5 py-10 @3xl:grid-cols-2 @3xl:px-10">
      <div className="flex flex-col gap-3">
        <Img src={p?.images[0]?.url} alt={p?.title ?? ""} label={p?.title ?? "Product photo"} className={`${ratio} w-full normal-case tracking-normal`} />
        {flag(settings.showGallery) && (p?.images.length ?? 0) > 1 && <div className="grid grid-cols-2 gap-3">{p!.images.slice(1, 3).map((im) => <Img key={im.id} src={im.url} alt="" className="aspect-square w-full" />)}</div>}
      </div>
      <div className="flex flex-col gap-5">
        {flag(settings.showBreadcrumbs) && <span className="text-sm" style={{ color: "var(--store-muted)" }}>Home / {p?.collection.replace(/-/g, " ") ?? "collection"}</span>}
        <h1 className="text-3xl font-semibold leading-tight @3xl:text-4xl" style={heading}>{p?.title ?? "Product name"}</h1>
        <div className="text-2xl font-semibold" style={{ color: "var(--store-text)" }}>{v ? formatINR(v.pricePaise) : "₹0"}</div>
        <span className="flex h-12 items-center justify-center font-semibold" style={primaryBtn}>Add to cart</span>
        <p className="text-sm leading-relaxed" style={{ color: "var(--store-text)" }}>{p?.description ?? "Your product description appears here."}</p>
        {flag(settings.showHighlights) && (
          <ul className="flex flex-col gap-2 text-sm" style={{ color: "var(--store-muted)" }}>
            <li className="flex items-center gap-2"><Icon name="truck" size={16} /> Delivery and returns info</li>
            <li className="flex items-center gap-2"><Icon name="wallet" size={16} /> Cash on delivery (when installed)</li>
          </ul>
        )}
        <p className="rounded-md border border-dashed p-3 text-xs" style={{ borderColor: "var(--store-border)", color: "var(--store-muted)" }}>Product page core: photos, price, sizes and the buy button. Every product uses this layout.</p>
      </div>
    </div>
  );
}

/** Collection page core. Shared by the live page and the editor preview. */
export function MainCollection({ settings, ctx, handle = "all", q = "", sort = "featured" }: Props & { handle?: string; q?: string; sort?: string }) {
  let items = ctx.products.filter((p) => handle === "all" || p.collection === handle);
  if (q) items = items.filter((p) => p.title.toLowerCase().includes(q.toLowerCase()));
  if (sort === "price-asc") items = [...items].sort((a, b) => a.variants[0]!.pricePaise - b.variants[0]!.pricePaise);
  if (sort === "price-desc") items = [...items].sort((a, b) => b.variants[0]!.pricePaise - a.variants[0]!.pricePaise);
  const title = handle === "all" ? "All products" : ctx.collections.find((c) => c.handle === handle)?.title ?? handle;
  const cols = Math.min(4, Math.max(2, num(settings.columns, 4)));
  const cardStyle = str(settings.cardStyle, "standard") as "standard" | "compact" | "detailed" | "bordered";
  return (
    <div className="flex flex-col gap-6 px-5 py-10 @3xl:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold" style={heading}>{title}</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--store-muted)" }}>{items.length} products</p>
          {str(settings.intro) && <p className="mt-3 max-w-2xl whitespace-pre-line" style={{ color: "var(--store-muted)" }}>{str(settings.intro)}</p>}
        </div>
        {flag(settings.showSearch) && (
          <form className="flex flex-wrap gap-2">
            <label htmlFor="q" className="sr-only">Search</label>
            <input id="q" name="q" defaultValue={q} placeholder="Search" disabled={ctx.preview} className="h-11 border px-3" style={fieldStyle} />
            <label htmlFor="sort" className="sr-only">Sort</label>
            <select id="sort" name="sort" defaultValue={sort} disabled={ctx.preview} className="h-11 border px-3" style={fieldStyle}><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select>
            <button disabled={ctx.preview} className="h-11 px-4 font-semibold" style={primaryBtn}>Apply</button>
          </form>
        )}
      </div>
      {flag(settings.showCollections) && (
        <nav className="flex flex-wrap gap-2 text-sm" aria-label="Collections">
          {[{ handle: "all", title: "All" }, ...ctx.collections].map((c) => (
            <A ctx={ctx} key={c.handle} href={href(ctx, `/collections/${c.handle}`)} aria-current={c.handle === handle ? "page" : undefined} className="rounded-full border px-3 py-1.5"
              style={c.handle === handle ? { background: "var(--store-primary)", color: "var(--store-on-primary)", borderColor: "var(--store-primary)" } : { borderColor: "var(--store-border)", color: "var(--store-text)" }}>{c.title}</A>
          ))}
        </nav>
      )}
      {items.length === 0 ? <p className="py-16 text-center" style={{ color: "var(--store-muted)" }}>No products found.</p> : (
        <div className={`grid grid-cols-2 gap-x-5 gap-y-8 ${cols === 2 ? "@3xl:grid-cols-2" : cols === 3 ? "@3xl:grid-cols-3" : "@3xl:grid-cols-4"}`}>{items.map((p) => <ProductCard key={p.id} product={p} ctx={ctx} style={cardStyle} />)}</div>
      )}
    </div>
  );
}

/** Editor preview of the cart page core; the live page renders the shopper's real cart. */
function MainCart({ settings, ctx }: Props) {
  const lines = ctx.products.slice(0, 2);
  const total = lines.reduce((a, p) => a + (p.variants[0]?.pricePaise ?? 0), 0);
  return (
    <div className="grid gap-10 px-5 py-10 @3xl:grid-cols-[1fr_340px] @3xl:px-10">
      <section className="flex flex-col gap-2">
        <h1 className="mb-4 text-3xl font-semibold" style={heading}>{str(settings.heading, "Your cart")}</h1>
        {lines.map((p) => (
          <div key={p.id} className="flex items-center gap-4 border-b py-4" style={{ borderColor: "var(--store-border)" }}>
            <Img src={p.images[0]?.url} alt="" className="size-16 shrink-0" />
            <div className="flex-1 text-sm" style={{ color: "var(--store-text)" }}>{p.title}</div>
            <span className="font-mono text-sm" style={{ color: "var(--store-text)" }}>{formatINR(p.variants[0]?.pricePaise ?? 0)}</span>
          </div>
        ))}
        {str(settings.note) && <p className="mt-3 whitespace-pre-line text-sm" style={{ color: "var(--store-muted)" }}>{str(settings.note)}</p>}
      </section>
      <aside className="flex flex-col gap-4 self-start p-6" style={surfaceCard()}>
        <h2 className="text-lg font-semibold">Order summary</h2>
        {flag(settings.showDiscount) && <span className="flex h-11 items-center border px-3 text-sm" style={{ ...fieldStyle, color: "var(--store-muted)" }}>Discount code</span>}
        <div className="flex justify-between border-t pt-3 font-semibold" style={{ borderColor: "var(--store-border)" }}><span>Total</span><span className="font-mono">{formatINR(total)}</span></div>
        <span className="flex h-12 items-center justify-center font-semibold" style={primaryBtn}>{str(settings.checkoutLabel, "Checkout")}</span>
      </aside>
    </div>
  );
}

/* ---------------- app-provided sections */
function RfqForm({ settings, ctx }: Props) {
  return (
    <section id="rfq" className="mx-5 mb-12 grid overflow-hidden border @3xl:mx-10 @3xl:grid-cols-[1fr_1.3fr]" style={{ borderRadius: "var(--store-radius)", borderColor: "var(--store-border)" }}>
      <div className="flex flex-col gap-3 p-8" style={{ background: "color-mix(in srgb, var(--store-primary) 7%, var(--store-bg))" }}>
        <div className="font-mono text-[11px] uppercase tracking-[0.08em]" style={{ color: "var(--store-muted)" }}>Request a quote · B2B</div>
        <h2 className="text-[26px] font-semibold" style={heading}>{str(settings.heading)}</h2>
        <p style={{ color: "var(--store-muted)" }}>{str(settings.body)}</p>
      </div>
      <form className="grid gap-4 p-8 @2xl:grid-cols-2" style={{ background: "var(--store-surface)" }} action={ctx.preview ? undefined : `${ctx.base}/api/rfq`} method="post">
        {[["rfq-product", "product", "Product & size", "text"], ["rfq-qty", "quantity", "Quantity", "text"], ["rfq-gstin", "gstin", "GSTIN (optional)", "text"], ["rfq-phone", "phone", "Mobile (WhatsApp)", "tel"]].map(([id, name, label, type]) => (
          <div key={id} className="flex flex-col gap-1.5"><label htmlFor={id} className="text-[13px] font-medium">{label}</label><input id={id} name={name} type={type} required={name !== "gstin"} className="h-11 border px-3" style={{ borderColor: "var(--store-border)", borderRadius: "var(--store-radius)" }} /></div>
        ))}
        <div className="flex justify-end @2xl:col-span-2"><button disabled={ctx.preview} className="h-11 px-7 font-semibold" style={accentBtn}>Send request</button></div>
      </form>
    </section>
  );
}

function Reviews({ settings }: Props) {
  return (
    <section className="flex flex-col gap-4 px-5 py-12 @3xl:px-10">
      <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "Customer reviews")}</h2>
      <p className="flex items-center gap-2 text-sm"><span className="flex" style={{ color: "var(--store-accent)" }}>{[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="star" size={16} fill="currentColor" />)}</span> 4.8 average from verified buyers</p>
    </section>
  );
}

function WhatsAppButton({ settings, ctx }: Props) {
  const phone = str(settings.phone, ctx.store.settings.phone).replace(/\D/g, "");
  return (
    <A ctx={ctx} href={ctx.preview || !phone ? undefined : `https://wa.me/${phone}`} aria-label="Chat on WhatsApp" className="fixed bottom-6 right-6 z-20 flex size-14 items-center justify-center rounded-full bg-[#1a7f4b] text-white shadow-lg">
      <Icon name="whatsapp" size={26} />
    </A>
  );
}

export const SECTION_COMPONENTS: Record<SectionType, (p: Props) => ReactNode> = {
  announcement: Announcement, header: Header, hero: Hero, "featured-products": FeaturedProducts, "collection-list": CollectionList,
  "image-with-text": ImageWithText, "rich-text": RichText, testimonials: Testimonials, newsletter: Newsletter, footer: Footer,
  slideshow: Slideshow, "promo-cards": PromoCards, "trust-badges": TrustBadges, countdown: Countdown, faq: Faq,
  "logo-cloud": LogoCloud, "multi-column": MultiColumn, video: Video, "contact-form": ContactForm, map: MapSection,
  "cta-banner": CtaBanner, stats: Stats, gallery: Gallery, "shipping-banner": ShippingBanner, spacer: Spacer, "page-text": PageText,
  "main-product": MainProduct, "main-collection": MainCollection, "main-cart": MainCart,
  "rfq-form": RfqForm, reviews: Reviews, "whatsapp-button": WhatsAppButton,
};

export const SECTION_LABELS: Record<SectionType, string> = {
  announcement: "Announcement bar", header: "Header", hero: "Hero banner", "featured-products": "Featured products", "collection-list": "Collection list",
  "image-with-text": "Image with text", "rich-text": "Rich text", testimonials: "Testimonials", newsletter: "Newsletter", footer: "Footer",
  slideshow: "Slideshow / banners", "promo-cards": "Promo cards", "trust-badges": "Trust badges", countdown: "Countdown / sale timer",
  faq: "FAQ accordion", "logo-cloud": "Logo cloud", "multi-column": "Multi-column", video: "Video", "contact-form": "Contact form",
  map: "Map / location", "cta-banner": "CTA banner", stats: "Stats / social proof", gallery: "Image gallery",
  "shipping-banner": "Shipping banner", spacer: "Spacer", "page-text": "Page text",
  "main-product": "Product details", "main-collection": "Product grid", "main-cart": "Cart items & summary",
  "rfq-form": "Quote request form", reviews: "Product reviews", "whatsapp-button": "WhatsApp button",
};

export const SECTION_REQUIRES_APP: Partial<Record<SectionType, string>> = {
  "rfq-form": "b2b-wholesale", reviews: "product-reviews", "whatsapp-button": "whatsapp-chat",
};

export const SECTION_DEFAULTS: Record<SectionType, Section["settings"]> = {
  announcement: { text: "Free shipping on orders above ₹999", cta: "", link: "" },
  header: { menu: '[["Shop","/collections/all"],["Contact","/pages/contact"]]', logoSize: "md", align: "left", sticky: false, showSearch: true, showAccount: true },
  hero: { layout: "split", heading: "Your headline here", subheading: "Say what makes your products special.", cta: "Shop now", link: "", image: "Hero image" },
  "featured-products": { heading: "Featured products", count: 8, collection: "all", cardStyle: "standard" },
  "collection-list": { heading: "Shop by collection" },
  "image-with-text": { heading: "Our story", body: "Tell customers about your brand.", imageSide: "left" },
  "rich-text": { heading: "Why shop with us", body: "Add a short message." },
  testimonials: { heading: "What customers say", items: "Great quality!|A happy customer" },
  newsletter: { heading: "Stay in touch", body: "New launches and offers, once a month." },
  footer: {
    text: "Thank you for shopping with us", linksHeading: "Help",
    links: "Shipping & delivery|/pages/shipping;Returns & refunds|/pages/returns;Privacy policy|/pages/privacy", columns: "", showContact: true,
    instagram: "", facebook: "", youtube: "", x: "", linkedin: "",
  },
  slideshow: { slides: "Summer edit|Fresh arrivals for the season|Shop now|Slide 1;Festive picks|Handpicked for celebrations|Explore|Slide 2", autoplay: "off" },
  "promo-cards": { heading: "Shop the edit", cards: "New arrivals|Just landed this week|Shop new;Bestsellers|Customer favourites|Shop best;Sale|Limited-time deals|View offers", columns: 3 },
  "trust-badges": { items: "truck|Free shipping|On orders above ₹999;shield|Secure checkout|UPI, cards & COD;undo|Easy returns|7-day hassle-free returns;chat|Support|We are here to help" },
  countdown: { heading: "Sale ends soon", endsAt: "48", cta: "Shop the sale", link: "" },
  faq: { heading: "FAQs", items: "How long does shipping take?|3–5 business days across India.;What is your return policy?|Unused items can be returned within 7 days.;Do you offer COD?|Yes, cash on delivery is available on most orders." },
  "logo-cloud": { heading: "As featured in", logos: "Brand One;Brand Two;Brand Three;Brand Four;Brand Five" },
  "multi-column": { heading: "Why shop with us", columns: "Quality|Materials chosen with care.;Speed|Dispatched in 24–48 hours.;Care|Friendly support when you need it.", count: 3 },
  video: { heading: "See it in action", videoUrl: "", poster: "Video cover" },
  "contact-form": { heading: "Contact us", body: "Questions about an order or product? Send us a message." },
  map: { heading: "Visit us", address: "Your store address", embedUrl: "" },
  "cta-banner": { heading: "Ready to shop?", body: "Browse the full catalogue and find your next favourite.", cta: "Shop now", link: "" },
  stats: { items: "10k+|Happy customers;50+|Cities served;4.8★|Average rating;24h|Dispatch time" },
  gallery: { heading: "Gallery", images: "Look 1;Look 2;Look 3;Look 4;Look 5;Look 6" },
  "shipping-banner": { text: "Free shipping on orders above ₹999 · Easy 7-day returns", tone: "soft" },
  spacer: { size: "md" },
  "page-text": { heading: "Page title", body: "Write your text here. Leave a blank line to start a new paragraph.", align: "left" },
  "main-product": { ...MAIN_DEFAULTS.product },
  "main-collection": { ...MAIN_DEFAULTS.collection },
  "main-cart": { ...MAIN_DEFAULTS.cart },
  "rfq-form": { heading: "Request a quote", body: "Tell us what you need and we will reply with a price." },
  reviews: { heading: "Customer reviews" },
  "whatsapp-button": { phone: "" },
};

const FONTS: Record<ThemeTokens["font"], string> = {
  sans: '"IBM Plex Sans", "Noto Sans Devanagari", system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", "Noto Serif Devanagari", serif',
  display: '"Archivo", "Helvetica Neue", Arial, sans-serif',
  rounded: '"Nunito", "Segoe UI", system-ui, sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, monospace',
};

const CARD_SHADOWS: Record<ThemeTokens["cardStyle"], string> = {
  flat: "none",
  bordered: "none",
  elevated: "0 8px 24px color-mix(in srgb, var(--store-text) 12%, transparent)",
};

/** Theme tokens → CSS variables on the storefront root. */
export function themeStyle(tokens: ThemeTokens | (Partial<ThemeTokens> & ThemeTokens)): CSSProperties {
  const t = normalizeTokens(tokens);
  return {
    ["--store-primary" as string]: t.primary, ["--store-accent" as string]: t.accent,
    ["--store-on-primary" as string]: t.onPrimary, ["--store-on-accent" as string]: t.onAccent,
    ["--store-bg" as string]: t.background, ["--store-text" as string]: t.text,
    ["--store-surface" as string]: t.surface, ["--store-muted" as string]: t.muted, ["--store-border" as string]: t.border,
    ["--store-radius" as string]: `${t.radius}px`, ["--store-font" as string]: FONTS[t.font],
    ["--store-card-shadow" as string]: CARD_SHADOWS[t.cardStyle],
    ["--store-card-border" as string]: t.cardStyle === "flat" ? "0 solid transparent" : `1px solid ${t.border}`,
    background: t.background, color: t.text,
  };
}

export function visibleSections(theme: Theme, installedApps: string[]) {
  return theme.sections.filter((s) => !s.hidden && (!SECTION_REQUIRES_APP[s.type] || installedApps.includes(SECTION_REQUIRES_APP[s.type]!)));
}

export function SectionView({ section, ctx }: { section: Section; ctx: SectionContext }) {
  const Cmp = SECTION_COMPONENTS[section.type];
  if (!Cmp) return null;
  return <Cmp settings={section.settings} ctx={ctx} />;
}

export function StorefrontRenderer({ theme, ctx, only }: { theme: Theme; ctx: SectionContext; only?: SectionType[] }) {
  const sections = visibleSections(theme, ctx.store.installedApps).filter((s) => !only || only.includes(s.type));
  return <>{sections.map((s) => <SectionView key={s.id} section={s} ctx={ctx} />)}</>;
}

/** Body sections rendered on the store home (chrome types live in the layout). */
export const HOME_BODY_SECTIONS: SectionType[] = [
  "hero", "slideshow", "shipping-banner", "featured-products", "collection-list", "promo-cards",
  "trust-badges", "countdown", "image-with-text", "rich-text", "multi-column", "stats", "gallery",
  "video", "logo-cloud", "testimonials", "faq", "cta-banner", "newsletter", "contact-form", "map",
  "spacer", "page-text", "rfq-form", "reviews", "whatsapp-button",
];
