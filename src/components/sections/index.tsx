import type { ComponentProps, CSSProperties, ReactNode } from "react";
import type { Collection, Product, Section, SectionType, Store, Theme, ThemeTokens } from "@/lib/types";
import { normalizeTokens } from "@/lib/theme-tokens";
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
const parts = (raw: string, sep = ";") => raw.split(sep).map((x) => x.trim()).filter(Boolean);

const primaryBtn: CSSProperties = { background: "var(--store-primary)", color: "var(--store-on-primary)", borderRadius: "var(--store-radius)" };
const accentBtn: CSSProperties = { background: "var(--store-accent)", color: "var(--store-on-accent)", borderRadius: "var(--store-radius)" };
const heading: CSSProperties = { fontFamily: "var(--store-font)", color: "var(--store-text)" };
const surfaceCard = (extra?: CSSProperties): CSSProperties => ({
  background: "var(--store-surface)", color: "var(--store-text)", borderRadius: "var(--store-radius)",
  border: "var(--store-card-border)", boxShadow: "var(--store-card-shadow)", ...extra,
});
const href = (ctx: SectionContext, path: string) => (ctx.preview ? undefined : `${ctx.base}${path}`);

function A({ ctx, href: to, ...rest }: { ctx: SectionContext } & ComponentProps<"a">) {
  if (ctx.preview) { const { target: _t, rel: _r, ...span } = rest; return <span {...(span as ComponentProps<"span">)} />; }
  return <a href={to} {...rest} />;
}

const TRUST_ICONS: Record<string, IconName> = {
  truck: "truck", shipping: "truck", shield: "shield", secure: "lock", lock: "lock",
  return: "undo", returns: "undo", star: "star", support: "chat", chat: "chat", pin: "pin", tag: "tag",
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
      {link ? <A ctx={ctx} href={link.startsWith("http") ? link : href(ctx, link.startsWith("/") ? link : `/${link}`)} className="inline-flex flex-wrap items-center justify-center gap-1">{inner}</A> : inner}
    </div>
  );
}

function Header({ settings, ctx }: Props) {
  const menu = str(settings.menu, "Shop|About|Contact").split("|").filter(Boolean);
  return (
    <header className="flex h-[72px] items-center gap-8 border-b px-5 @3xl:px-10" style={{ borderColor: "var(--store-border)", background: "var(--store-bg)" }}>
      <A ctx={ctx} href={href(ctx, "/") ?? undefined} className="flex items-center gap-3 text-xl font-bold tracking-tight" style={heading}>
        {ctx.store.logo?.url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={ctx.store.logo.url} alt={ctx.store.name} className="h-10 w-auto max-w-[180px] object-contain" />
          : ctx.store.name}
      </A>
      <nav className="hidden gap-6 text-sm @3xl:flex" aria-label="Store">
        {menu.map((m, i) => <A ctx={ctx} key={m} href={href(ctx, i === 0 ? "/collections/all" : `/#${m.toLowerCase()}`)} style={{ color: "var(--store-text)" }}>{m}</A>)}
      </nav>
      <div className="flex-1" />
      <A ctx={ctx} href={href(ctx, "/collections/all")} aria-label="Search" style={{ color: "var(--store-text)" }}><Icon name="search" size={20} /></A>
      <A ctx={ctx} href={href(ctx, "/account")} aria-label="Your account" style={{ color: "var(--store-text)" }}><Icon name="user" size={21} /></A>
      <A ctx={ctx} href={href(ctx, "/cart")} aria-label={`Cart, ${ctx.cartCount ?? 0} items`} className="relative" style={{ color: "var(--store-text)" }}>
        <Icon name="cart" size={22} />
        {!!ctx.cartCount && <span className="absolute -right-2 -top-2 flex size-[18px] items-center justify-center rounded-full text-[10px] font-semibold" style={accentBtn}>{ctx.cartCount}</span>}
      </A>
    </header>
  );
}

function Hero({ settings, ctx }: Props) {
  const layout = str(settings.layout, "split");
  const text = (
    <div className={`flex flex-col gap-5 ${layout === "centered" ? "items-center text-center" : ""}`}>
      <h1 className="max-w-2xl text-4xl font-bold leading-[1.08] @3xl:text-[52px]" style={{ ...heading, color: layout === "full" ? "#fff" : "var(--store-text)" }}>{str(settings.heading)}</h1>
      <p className="max-w-xl text-[17px]" style={{ color: layout === "full" ? "rgba(255,255,255,.85)" : "var(--store-muted)" }}>{str(settings.subheading)}</p>
      <A ctx={ctx} href={href(ctx, ctx.store.installedApps.includes("b2b-wholesale") && /quote/i.test(str(settings.cta)) ? "/#rfq" : "/collections/all")} className="inline-flex h-12 items-center self-start px-7 font-semibold" style={{ ...primaryBtn, alignSelf: layout === "centered" ? "center" : "flex-start" }}>{str(settings.cta, "Shop now")}</A>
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
  const items = parts(str(settings.items)).map((x) => x.split("|"));
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10" style={{ background: "color-mix(in srgb, var(--store-primary) 6%, var(--store-bg))" }}>
      <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "What customers say")}</h2>
      <div className="grid gap-5 @3xl:grid-cols-3">
        {items.map(([q, who]) => (
          <figure key={q} className="flex flex-col gap-3 p-6" style={surfaceCard()}>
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

function Footer({ settings, ctx }: Props) {
  const help = parts(str(settings.links, "Shipping & delivery|/pages/shipping;Returns & refunds|/pages/returns;Privacy policy|/pages/privacy")).map((x) => {
    const [label, path] = x.split("|");
    return { label: label?.trim() || x, path: (path ?? "").trim() };
  });
  const extra = parts(str(settings.columns)).map((x) => {
    const [title, body] = x.split("|");
    return { title: title?.trim() || "", body: body?.trim() || "" };
  }).filter((c) => c.title);
  return (
    <footer className="flex flex-col gap-6 px-5 py-10 text-sm @3xl:px-10" style={{ background: "color-mix(in srgb, var(--store-text) 94%, #000)", color: "rgba(255,255,255,.8)" }} id="contact">
      <div className={`grid gap-6 ${extra.length ? "@3xl:grid-cols-4" : "@3xl:grid-cols-3"}`}>
        <div className="flex flex-col gap-2"><b className="text-base text-white">{ctx.store.name}</b><span>{str(settings.text)}</span></div>
        <div className="flex flex-col gap-2">
          <b className="text-white">Help</b>
          {help.map((l) => l.path
            ? <A ctx={ctx} key={l.label} href={l.path.startsWith("http") ? l.path : href(ctx, l.path.startsWith("/") ? l.path : `/${l.path}`)} className="text-white/80 hover:text-white">{l.label}</A>
            : <span key={l.label}>{l.label}</span>)}
        </div>
        <div className="flex flex-col gap-2"><b className="text-white">Contact</b><span>{ctx.store.settings.email}</span><span>{ctx.store.settings.phone}</span>{ctx.store.settings.gstin && <span>GSTIN {ctx.store.settings.gstin}</span>}</div>
        {extra.map((c) => <div key={c.title} className="flex flex-col gap-2"><b className="text-white">{c.title}</b><span>{c.body}</span></div>)}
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
  const slides = parts(str(settings.slides, "Summer edit|Fresh arrivals for the season|Shop now|Slide 1;Festive picks|Handpicked for celebrations|Explore|Slide 2"));
  return (
    <section className="flex flex-col gap-4 px-5 py-8 @3xl:px-10" aria-label="Slideshow">
      <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
        {slides.map((raw, i) => {
          const [title, sub, cta, image] = raw.split("|").map((x) => x.trim());
          return (
            <article key={`${title}-${i}`} className="relative flex min-h-[280px] w-[85%] shrink-0 snap-center flex-col justify-end overflow-hidden p-6 @3xl:w-[70%]"
              style={{ ...surfaceCard(), background: "color-mix(in srgb, var(--store-primary) 88%, #000)", color: "var(--store-on-primary)" }}>
              <span className="absolute right-4 top-4 font-mono text-[11px] uppercase tracking-wider opacity-60">{image || `Slide ${i + 1}`}</span>
              <h2 className="text-2xl font-semibold @3xl:text-3xl" style={{ fontFamily: "var(--store-font)" }}>{title}</h2>
              {sub && <p className="mt-2 max-w-md opacity-90">{sub}</p>}
              {cta && <A ctx={ctx} href={href(ctx, "/collections/all")} className="mt-4 inline-flex h-11 w-fit items-center px-5 font-semibold" style={accentBtn}>{cta}</A>}
            </article>
          );
        })}
      </div>
      {str(settings.autoplay) === "on" && <p className="text-center text-xs" style={{ color: "var(--store-muted)" }}>Autoplay-ready slideshow</p>}
    </section>
  );
}

function PromoCards({ settings, ctx }: Props) {
  const cards = parts(str(settings.cards, "New arrivals|Just landed this week|Shop new;Bestsellers|Customer favourites|Shop best;Sale|Limited-time deals|View offers"));
  const cols = Math.min(4, Math.max(2, num(settings.columns, 3)));
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10">
      {str(settings.heading) && <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading)}</h2>}
      <div className={`grid gap-4 ${cols <= 2 ? "@3xl:grid-cols-2" : cols >= 4 ? "@3xl:grid-cols-4" : "@3xl:grid-cols-3"}`}>
        {cards.map((raw, i) => {
          const [title, body, cta] = raw.split("|").map((x) => x.trim());
          return (
            <article key={`${title}-${i}`} className="flex flex-col gap-3 p-6" style={surfaceCard()}>
              <h3 className="text-lg font-semibold" style={heading}>{title}</h3>
              {body && <p className="text-sm" style={{ color: "var(--store-muted)" }}>{body}</p>}
              {cta && <A ctx={ctx} href={href(ctx, "/collections/all")} className="text-sm font-semibold" style={{ color: "var(--store-primary)" }}>{cta} →</A>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function TrustBadges({ settings }: Props) {
  const items = parts(str(settings.items, "truck|Free shipping|On orders above ₹999;shield|Secure checkout|UPI, cards & COD;undo|Easy returns|7-day hassle-free returns;chat|Support|We are here to help"));
  return (
    <section className="grid gap-4 px-5 py-10 @3xl:grid-cols-4 @3xl:px-10" style={{ borderColor: "var(--store-border)", borderTopWidth: 1, borderBottomWidth: 1, borderStyle: "solid" }}>
      {items.map((raw, i) => {
        const [icon, title, body] = raw.split("|").map((x) => x.trim());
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
      <A ctx={ctx} href={href(ctx, "/collections/all")} className="inline-flex h-11 items-center px-6 font-semibold" style={primaryBtn}>{str(settings.cta, "Shop the sale")}</A>
    </section>
  );
}

function Faq({ settings }: Props) {
  const items = parts(str(settings.items, "How long does shipping take?|3–5 business days across India.;What is your return policy?|Unused items can be returned within 7 days.;Do you offer COD?|Yes, cash on delivery is available on most orders."));
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 px-5 py-12 @3xl:px-10" id="faq">
      <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading, "FAQs")}</h2>
      <div className="flex flex-col gap-2">
        {items.map((raw, i) => {
          const [q, a] = raw.split("|").map((x) => x.trim());
          return (
            <details key={`${q}-${i}`} className="group p-4" style={surfaceCard()}>
              <summary className="cursor-pointer list-none font-semibold" style={{ color: "var(--store-text)" }}>{q}</summary>
              {a && <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--store-muted)" }}>{a}</p>}
            </details>
          );
        })}
      </div>
    </section>
  );
}

function LogoCloud({ settings }: Props) {
  const logos = parts(str(settings.logos, "Brand One;Brand Two;Brand Three;Brand Four;Brand Five"));
  return (
    <section className="flex flex-col items-center gap-6 px-5 py-12 @3xl:px-10">
      {str(settings.heading) && <h2 className="text-center text-sm font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--store-muted)" }}>{str(settings.heading)}</h2>}
      <div className="flex flex-wrap items-center justify-center gap-6 @3xl:gap-10">
        {logos.map((l, i) => (
          l.startsWith("http")
            // eslint-disable-next-line @next/next/no-img-element
            ? <img key={`${l}-${i}`} src={l} alt="" className="h-8 w-auto max-w-[120px] object-contain opacity-70" />
            : <span key={`${l}-${i}`} className="rounded-md px-4 py-2 text-sm font-semibold" style={surfaceCard({ color: "var(--store-muted)" })}>{l}</span>
        ))}
      </div>
    </section>
  );
}

function MultiColumn({ settings }: Props) {
  const cols = parts(str(settings.columns, "Quality|Materials chosen with care.;Speed|Dispatched in 24–48 hours.;Care|Friendly support when you need it."));
  const n = Math.min(4, Math.max(2, num(settings.count, cols.length || 3)));
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10">
      {str(settings.heading) && <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading)}</h2>}
      <div className={`grid gap-6 ${n <= 2 ? "@3xl:grid-cols-2" : n >= 4 ? "@3xl:grid-cols-4" : "@3xl:grid-cols-3"}`}>
        {cols.slice(0, n).map((raw, i) => {
          const [title, body] = raw.split("|").map((x) => x.trim());
          return (
            <div key={`${title}-${i}`} className="flex flex-col gap-2">
              <h3 className="text-lg font-semibold" style={heading}>{title}</h3>
              {body && <p className="text-sm leading-relaxed" style={{ color: "var(--store-muted)" }}>{body}</p>}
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
  const embed = str(settings.embedUrl);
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
      <A ctx={ctx} href={href(ctx, "/collections/all")} className="inline-flex h-12 shrink-0 items-center px-7 font-semibold" style={accentBtn}>{str(settings.cta, "Shop now")}</A>
    </section>
  );
}

function Stats({ settings }: Props) {
  const items = parts(str(settings.items, "10k+|Happy customers;50+|Cities served;4.8★|Average rating;24h|Dispatch time"));
  return (
    <section className="grid gap-6 px-5 py-12 text-center @3xl:grid-cols-4 @3xl:px-10" style={{ background: "color-mix(in srgb, var(--store-primary) 6%, var(--store-bg))" }}>
      {items.map((raw, i) => {
        const [value, label] = raw.split("|").map((x) => x.trim());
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
  const images = parts(str(settings.images, "Look 1;Look 2;Look 3;Look 4;Look 5;Look 6"));
  return (
    <section className="flex flex-col gap-6 px-5 py-12 @3xl:px-10">
      {str(settings.heading) && <h2 className="text-[28px] font-semibold" style={heading}>{str(settings.heading)}</h2>}
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-3">
        {images.map((img, i) => (
          img.startsWith("http")
            // eslint-disable-next-line @next/next/no-img-element
            ? <img key={`${img}-${i}`} src={img} alt="" className="aspect-square w-full object-cover" style={{ borderRadius: "var(--store-radius)" }} />
            : <Img key={`${img}-${i}`} label={img} className="aspect-square w-full" />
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
  "cta-banner": CtaBanner, stats: Stats, gallery: Gallery, "shipping-banner": ShippingBanner, spacer: Spacer,
  "rfq-form": RfqForm, reviews: Reviews, "whatsapp-button": WhatsAppButton,
};

export const SECTION_LABELS: Record<SectionType, string> = {
  announcement: "Announcement bar", header: "Header", hero: "Hero banner", "featured-products": "Featured products", "collection-list": "Collection list",
  "image-with-text": "Image with text", "rich-text": "Rich text", testimonials: "Testimonials", newsletter: "Newsletter", footer: "Footer",
  slideshow: "Slideshow / banners", "promo-cards": "Promo cards", "trust-badges": "Trust badges", countdown: "Countdown / sale timer",
  faq: "FAQ accordion", "logo-cloud": "Logo cloud", "multi-column": "Multi-column", video: "Video", "contact-form": "Contact form",
  map: "Map / location", "cta-banner": "CTA banner", stats: "Stats / social proof", gallery: "Image gallery",
  "shipping-banner": "Shipping banner", spacer: "Spacer",
  "rfq-form": "Quote request form", reviews: "Product reviews", "whatsapp-button": "WhatsApp button",
};

export const SECTION_REQUIRES_APP: Partial<Record<SectionType, string>> = {
  "rfq-form": "b2b-wholesale", reviews: "product-reviews", "whatsapp-button": "whatsapp-chat",
};

export const SECTION_DEFAULTS: Record<SectionType, Section["settings"]> = {
  announcement: { text: "Free shipping on orders above ₹999", link: "", cta: "" },
  header: { menu: "Shop|About|Contact" },
  hero: { layout: "split", heading: "Your headline here", subheading: "Say what makes your products special.", cta: "Shop now", image: "Hero image" },
  "featured-products": { heading: "Featured products", count: 8, collection: "all", cardStyle: "standard" },
  "collection-list": { heading: "Shop by collection" },
  "image-with-text": { heading: "Our story", body: "Tell customers about your brand.", imageSide: "left" },
  "rich-text": { heading: "Why shop with us", body: "Add a short message." },
  testimonials: { heading: "What customers say", items: "Great quality!|A happy customer" },
  newsletter: { heading: "Stay in touch", body: "New launches and offers, once a month." },
  footer: { text: "Thank you for shopping with us", links: "Shipping & delivery|/pages/shipping;Returns & refunds|/pages/returns;Privacy policy|/pages/privacy", columns: "" },
  slideshow: { slides: "Summer edit|Fresh arrivals for the season|Shop now|Slide 1;Festive picks|Handpicked for celebrations|Explore|Slide 2", autoplay: "off" },
  "promo-cards": { heading: "Shop the edit", cards: "New arrivals|Just landed this week|Shop new;Bestsellers|Customer favourites|Shop best;Sale|Limited-time deals|View offers", columns: 3 },
  "trust-badges": { items: "truck|Free shipping|On orders above ₹999;shield|Secure checkout|UPI, cards & COD;undo|Easy returns|7-day hassle-free returns;chat|Support|We are here to help" },
  countdown: { heading: "Sale ends soon", endsAt: "48", cta: "Shop the sale" },
  faq: { heading: "FAQs", items: "How long does shipping take?|3–5 business days across India.;What is your return policy?|Unused items can be returned within 7 days.;Do you offer COD?|Yes, cash on delivery is available on most orders." },
  "logo-cloud": { heading: "As featured in", logos: "Brand One;Brand Two;Brand Three;Brand Four;Brand Five" },
  "multi-column": { heading: "Why shop with us", columns: "Quality|Materials chosen with care.;Speed|Dispatched in 24–48 hours.;Care|Friendly support when you need it.", count: 3 },
  video: { heading: "See it in action", videoUrl: "", poster: "Video cover" },
  "contact-form": { heading: "Contact us", body: "Questions about an order or product? Send us a message." },
  map: { heading: "Visit us", address: "Your store address", embedUrl: "" },
  "cta-banner": { heading: "Ready to shop?", body: "Browse the full catalogue and find your next favourite.", cta: "Shop now" },
  stats: { items: "10k+|Happy customers;50+|Cities served;4.8★|Average rating;24h|Dispatch time" },
  gallery: { heading: "Gallery", images: "Look 1;Look 2;Look 3;Look 4;Look 5;Look 6" },
  "shipping-banner": { text: "Free shipping on orders above ₹999 · Easy 7-day returns", tone: "soft" },
  spacer: { size: "md" },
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
  "spacer", "rfq-form", "reviews", "whatsapp-button",
];
