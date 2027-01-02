import type { Store } from "./types";

export type JourneyStep = { id: string; label: string; done: boolean; href: string };

/** Merchant path from blank store to first fulfilled order (shown on the dashboard). */
export function storeJourneySteps(store: Store, activeProducts: number, orderCount: number): JourneyStep[] {
  return [
    { id: "products", label: "Add products shoppers can buy", done: activeProducts > 0, href: "/dashboard/products" },
    { id: "home", label: "Design your home page (banners, collections, text)", done: store.theme.sections.some((s) => !["header", "footer", "announcement"].includes(s.type)), href: "/dashboard/editor?page=home" },
    { id: "product-page", label: "Set your shared product page layout", done: !!(store.theme.pages?.product?.length), href: "/dashboard/editor?page=product" },
    { id: "pages", label: "Add About or policy pages and link them in the menu", done: (store.theme.customPages?.length ?? 0) > 0, href: "/dashboard/online-store#pages" },
    { id: "publish", label: "Publish your design so shoppers see it", done: store.theme.version > 1 && !store.draftTheme, href: "/dashboard/editor" },
    { id: "payments", label: "Install Razorpay and/or Cash on delivery", done: store.installedApps.some((a) => a === "razorpay" || a === "cod"), href: "/dashboard/apps" },
    { id: "launch", label: store.status === "setup" ? "Launch the store to the public" : "Store is open to shoppers", done: store.status === "active", href: "/dashboard" },
    { id: "order", label: "Get and fulfil your first order (add tracking when you ship)", done: orderCount > 0, href: "/dashboard/orders" },
  ];
}