import type { IconName } from "@/components/ui/icon";

/**
 * What a built-in plugin adds to the merchant dashboard once installed: a sidebar entry, shortcut pages,
 * an Overview tab on its plugin home (/dashboard/apps/<id>) and the work it does by itself.
 * Plugins without an entry still get a plugin home with Activity and Settings.
 */
export type CountKey = "pendingReviews" | "newQuotes";
export type PluginManifest = {
  nav?: { label: string; href: string; icon: IconName; count?: CountKey };
  pages?: { href: string; label: string; blurb: string }[];
  /** Has an Overview tab (numbers and charts computed in src/lib/plugins/overview.ts). */
  overview?: boolean;
};

export const PLUGIN_MANIFESTS: Record<string, PluginManifest> = {
  "b2b-wholesale": {
    nav: { label: "Quote requests", href: "/dashboard/quotes", icon: "inbox", count: "newQuotes" },
  },
  "product-reviews": {
    nav: { label: "Reviews", href: "/dashboard/reviews", icon: "chat", count: "pendingReviews" },
    pages: [{ href: "/dashboard/reviews", label: "Moderate reviews", blurb: "Approve, reject or reply to what shoppers write." }],
    overview: true,
  },
  "abandoned-cart": {
    nav: { label: "Abandoned carts", href: "/dashboard/abandoned-carts", icon: "cart" },
    pages: [{ href: "/dashboard/abandoned-carts", label: "Open abandoned carts", blurb: "See who left items behind, what was sent and send a reminder yourself." }],
    overview: true,
  },
  "loyalty-points": { overview: true },
  "seo-booster": { overview: true },
};

export const manifestOf = (appId: string): PluginManifest => PLUGIN_MANIFESTS[appId] ?? {};
