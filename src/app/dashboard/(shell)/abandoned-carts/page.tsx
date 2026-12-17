import { listAbandonedCarts, pluginSettingsOf } from "@/lib/services";
import { Card, PageHeader, StatusPill, formatINR } from "@/components/ui";
import { requireStore, storeUrl } from "@/lib/portals/merchant";
import { num, str } from "@/lib/plugins/registry";

export const metadata = { title: "Abandoned carts" };

/** Public base of the store, absolute so it works inside an email or WhatsApp message. */
function absoluteStoreUrl(store: Parameters<typeof storeUrl>[0], origin: string) {
  const u = storeUrl(store);
  return u.startsWith("http") ? u : `${origin}${u}`;
}

export default async function AbandonedCarts() {
  const { store } = await requireStore();
  const settings = await pluginSettingsOf(store, "abandoned-cart");
  if (!settings) {
    return <div className="flex flex-col gap-5"><PageHeader title="Abandoned carts" /><Card className="p-6 text-sm">Install the <a href="/dashboard/apps" className="font-semibold text-teal-700">Abandoned Cart Recovery</a> plugin to see carts shoppers left behind.</Card></div>;
  }
  const wait = num(settings, "waitMinutes") || 60;
  const carts = await listAbandonedCarts(store.id, wait);
  const origin = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const base = absoluteStoreUrl(store, origin);
  const offer = str(settings, "offerCode");
  const template = str(settings, "message");
  const message = (c: (typeof carts)[number]) => template
    .replaceAll("{{name}}", c.name.split(" ")[0] || "there")
    .replaceAll("{{items}}", c.items.slice(0, 3).join(", "))
    .replaceAll("{{link}}", `${base}/recover/${c.id}`)
    .replaceAll("{{offer}}", offer ? `Use code ${offer} for a discount.` : "").trim();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Abandoned carts" subtitle={`Shoppers who left items in their cart more than ${wait} minutes ago and gave their email or phone. Each link puts their cart back for them.`}
        actions={<a href="/dashboard/apps/abandoned-cart" className="text-sm font-semibold text-teal-700">Plugin settings</a>} />
      {carts.length === 0 && <Card className="p-6 text-sm text-muted">No abandoned carts right now. A cart shows up here once a shopper types their email or phone at checkout, or is signed in, and leaves without paying.</Card>}
      <div className="flex flex-col gap-3">
        {carts.map((c) => {
          const text = message(c);
          return (
            <Card key={c.id} className="flex flex-col gap-2 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <b>{c.name || c.email || c.phone}</b>
                <StatusPill tone="warn">{formatINR(c.valuePaise)}</StatusPill>
                <span className="text-xs text-muted">{new Date(c.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
              </div>
              <p className="text-sm text-muted">{c.items.join(" · ")}</p>
              <div className="flex flex-wrap gap-2 pt-1 text-sm">
                {c.email && <a className="inline-flex h-9 items-center rounded-control bg-teal-700 px-3 font-semibold text-white" href={`mailto:${c.email}?subject=${encodeURIComponent(`You left something in your cart at ${store.name}`)}&body=${encodeURIComponent(text)}`}>Email reminder</a>}
                {c.phone && <a className="inline-flex h-9 items-center rounded-control border border-control px-3 font-semibold" target="_blank" rel="noopener" href={`https://wa.me/${c.phone.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}?text=${encodeURIComponent(text)}`}>WhatsApp reminder</a>}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
