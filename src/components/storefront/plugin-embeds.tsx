import type { InstalledPlugin } from "@/lib/services";
import { TRACKING_ID, safeLink, str } from "@/lib/plugins/registry";
import { BannerPopup } from "./banner-popup";

const TONES: Record<string, { background: string; color: string }> = {
  primary: { background: "var(--store-primary)", color: "var(--store-on-primary)" },
  accent: { background: "var(--store-accent)", color: "var(--store-on-accent)" },
  dark: { background: "#16202A", color: "#FFFFFF" },
};

const toneOf = (p: InstalledPlugin) => TONES[str(p.settings, "tone")] ?? TONES.primary!;

/** A same-site link ("/collections/all") gets the store's base path; https links are used as they are. */
const href = (link: string, base: string) => (link.startsWith("/") ? `${base}${link}` : link);

function BannerBody({ p, base }: { p: InstalledPlugin; base: string }) {
  const link = safeLink(p.settings.linkUrl);
  const label = str(p.settings, "linkLabel");
  return (
    <>
      <span>{str(p.settings, "message")}</span>
      {link && label && <a href={href(link, base)} {...(link.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="font-semibold underline underline-offset-2">{label}</a>}
    </>
  );
}

/**
 * Storefront output of config plugins: banners (top / bottom / pop-up) and tracking embeds.
 * `where="top"` renders above the header, `where="bottom"` after the footer.
 */
export function PluginEmbeds({ plugins, base, nonce, where }: { plugins: InstalledPlugin[]; base: string; nonce: string; where: "top" | "bottom" }) {
  const config = plugins.filter((p) => p.app.kind === "config");
  const banners = config.filter((p) => p.app.pluginType === "storefront-banner" && str(p.settings, "message"));
  if (where === "top") {
    return <>{banners.filter((p) => str(p.settings, "position") === "top").map((p) => (
      <div key={p.app.id} data-plugin={p.app.id} className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-sm" style={toneOf(p)}><BannerBody p={p} base={base} /></div>
    ))}</>;
  }
  const embeds = config.filter((p) => p.app.pluginType === "tracking-embed" && p.app.embed && TRACKING_ID.test(str(p.settings, "trackingId")));
  return (
    <>
      {banners.filter((p) => str(p.settings, "position") === "bottom").map((p) => (
        <div key={p.app.id} data-plugin={p.app.id} className="sticky bottom-0 z-40 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2.5 text-center text-sm shadow-[0_-2px_8px_rgba(0,0,0,.12)]" style={toneOf(p)}><BannerBody p={p} base={base} /></div>
      ))}
      {banners.filter((p) => str(p.settings, "position") === "popup").slice(0, 1).map((p) => (
        <BannerPopup key={p.app.id} id={p.app.id} style={toneOf(p)}><BannerBody p={p} base={base} /></BannerPopup>
      ))}
      {embeds.map((p) => {
        const id = str(p.settings, "trackingId");
        const fill = (s: string) => s.replaceAll("{{id}}", id);
        const src = p.app.embed?.scriptSrc ? fill(p.app.embed.scriptSrc) : "";
        const code = p.app.embed?.inlineCode ? fill(p.app.embed.inlineCode) : "";
        return (
          <span key={p.app.id} hidden data-plugin={p.app.id}>
            {src && /^https:\/\//.test(src) && <script nonce={nonce} async src={src} />}
            {code && <script nonce={nonce} dangerouslySetInnerHTML={{ __html: code }} />}
          </span>
        );
      })}
    </>
  );
}
