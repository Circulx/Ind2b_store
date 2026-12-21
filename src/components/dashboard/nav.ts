import type { NavItem } from "@/components/ui";
import type { Store } from "@/lib/types";
import { PLUGIN_MANIFESTS, type CountKey } from "@/lib/plugins/manifest";

/** Merchant dashboard navigation. Plugin pages (from each plugin's manifest) appear when the plugin is installed. */
export function dashboardNav(store: Pick<Store, "installedApps">, counts: { toFulfil?: number } & Partial<Record<CountKey, number>> = {}): NavItem[] {
  const plugins = Object.entries(PLUGIN_MANIFESTS)
    .filter(([id, m]) => m.nav && store.installedApps.includes(id))
    .map(([, m]) => {
      const n = m.nav!.count ? counts[m.nav!.count] : 0;
      return { label: m.nav!.label, href: m.nav!.href, icon: m.nav!.icon, ...(n ? { count: n } : {}) };
    });
  return [
    { label: "Home", href: "/dashboard", icon: "home", exact: true },
    { label: "Orders", href: "/dashboard/orders", icon: "box", ...(counts.toFulfil ? { count: counts.toFulfil } : {}) },
    { label: "Products", href: "/dashboard/products", icon: "tag" },
    { label: "Customers", href: "/dashboard/customers", icon: "users" },
    ...plugins,
    { label: "Discounts", href: "/dashboard/discounts", icon: "receipt" },
    { label: "Analytics", href: "/dashboard/analytics", icon: "chart" },
    { label: "Online store", href: "/dashboard/online-store", icon: "store" },
    { label: "Plugins", href: "/dashboard/apps", icon: "layers" },
    { label: "Settings", href: "/dashboard/settings", icon: "settings" },
    { label: "Account & security", href: "/dashboard/account", icon: "lock" },
  ];
}
