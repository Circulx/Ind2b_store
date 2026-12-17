import { notFound } from "next/navigation";
import { getApp, listProducts } from "@/lib/services";
import { Banner, ButtonLink, Card, PageHeader, StatusPill } from "@/components/ui";
import { requireStore, storeUrl } from "@/lib/portals/merchant";
import { PluginSettingsForm } from "@/components/dashboard/plugin-settings-form";
import { savePluginSettingsAction } from "@/actions/dashboard";
import { PLUGIN_TYPES, resolveSettings, schemaFor } from "@/lib/plugins/registry";
import { auditProducts } from "@/lib/plugins/seo-audit";

export const metadata = { title: "Plugin settings" };

/** Where each built-in plugin's own tools live. */
const TOOLS: Record<string, { href: string; label: string; blurb: string }> = {
  "product-reviews": { href: "/dashboard/reviews", label: "Moderate reviews", blurb: "Approve or reject what shoppers write." },
  "abandoned-cart": { href: "/dashboard/abandoned-carts", label: "Open abandoned carts", blurb: "See who left items behind and send a reminder." },
};

export default async function PluginSettings({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ installed?: string }> }) {
  const [{ id }, sp, { store }] = await Promise.all([params, searchParams, requireStore()]);
  const app = await getApp(id);
  if (!app) notFound();
  const on = store.installedApps.includes(app.id);
  const schema = schemaFor(app);
  const values = resolveSettings(app, store.pluginSettings?.[app.id]);
  const tool = TOOLS[app.id];
  const audit = app.id === "seo-booster" && on ? auditProducts(await listProducts(store.id, { activeOnly: true })) : null;
  const typeInfo = app.kind === "config" && app.pluginType ? PLUGIN_TYPES[app.pluginType] : null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow={<a href="/dashboard/apps" className="text-teal-700">← Plugins</a>}
        title={<span className="flex flex-wrap items-center gap-3">{app.name}{on ? <StatusPill tone="ok">Installed</StatusPill> : <StatusPill tone="neutral">Not installed</StatusPill>}</span>}
        subtitle={app.summary}
        actions={on ? <ButtonLink href={storeUrl(store)} external variant="secondary" icon="eye">View store</ButtonLink> : undefined} />
      {sp.installed && <Banner tone="ok" icon="check-circle">{app.name} is installed. Review the settings below, then save.</Banner>}
      {!on && <Banner>Install this plugin from the <a href="/dashboard/apps" className="font-semibold text-teal-700">Plugins page</a> to change its settings.</Banner>}
      {typeInfo && <p className="text-sm text-muted">{typeInfo.summary}</p>}

      {on && tool && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <span><b>{tool.label}.</b> <span className="text-muted">{tool.blurb}</span></span>
          <ButtonLink href={tool.href} variant="secondary">{tool.label}</ButtonLink>
        </Card>
      )}

      {on && schema.fields.length > 0 && <PluginSettingsForm action={savePluginSettingsAction.bind(null, app.id)} fields={schema.fields} values={values} />}
      {on && schema.fields.length === 0 && <Card className="p-5 text-sm text-muted">This plugin needs no settings. It works as soon as it is installed.</Card>}

      {app.id === "loyalty-points" && on && <LoyaltyHelp values={values} />}
      {audit && (
        <Card className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Product SEO check</h2>
            <StatusPill tone={audit.score >= 80 ? "ok" : audit.score >= 50 ? "warn" : "bad"}>{audit.score}% of products look good</StatusPill>
          </div>
          {audit.issues.length === 0 && <p className="text-sm text-muted">Every active product has a description, a photo with alt text and a distinct title.</p>}
          <ul className="flex flex-col divide-y divide-line-soft text-sm">
            {audit.issues.map((i) => (
              <li key={i.productId} className="flex flex-col gap-1 py-3">
                <a href={`/dashboard/products/${i.productId}`} className="font-medium text-teal-700">{i.title}</a>
                <ul className="list-disc pl-5 text-xs text-muted">{i.problems.map((p) => <li key={p}>{p}</li>)}</ul>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">Your sitemap is published at <span className="font-mono">{storeUrl(store)}/sitemap.xml</span> and robots rules at <span className="font-mono">/robots.txt</span>.</p>
        </Card>
      )}
    </div>
  );
}

function LoyaltyHelp({ values }: { values: Record<string, string | number | boolean> }) {
  const earn = Number(values.earnPer100) || 0, value = Number(values.pointValueRupees) || 0;
  return (
    <Card className="p-5 text-sm text-muted">
      <b className="text-ink">How it works for your shoppers:</b> a signed-in shopper spending ₹1,000 earns <b className="text-ink">{Math.floor(earn * 10)}</b> points, worth ₹{(Math.floor(earn * 10) * value).toFixed(2)}.
      They can pay up to {String(values.maxRedeemPct)}% of an order with points once they have {String(values.minRedeem)}. Points are added when the order is placed and taken back if it is cancelled or returned.
    </Card>
  );
}
