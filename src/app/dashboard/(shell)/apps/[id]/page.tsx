import { notFound } from "next/navigation";
import { after } from "next/server";
import { getApp } from "@/lib/services";
import { Banner, ButtonLink, Card, PageHeader, StatusPill, Tabs } from "@/components/ui";
import { requireStore, storeViewUrl } from "@/lib/portals/merchant";
import { PluginSettingsForm } from "@/components/dashboard/plugin-settings-form";
import { PluginActivityTab, PluginOverview } from "@/components/dashboard/plugin-home";
import { savePluginSettingsAction } from "@/actions/dashboard";
import { PLUGIN_TYPES, resolveSettings, schemaFor } from "@/lib/plugins/registry";
import { manifestOf } from "@/lib/plugins/manifest";
import { AUTOMATIONS } from "@/lib/plugins/automations";
import { runDueJobs } from "@/lib/plugins/runtime";

export const metadata = { title: "Plugin" };

type Tab = "overview" | "activity" | "settings";

/** Plugin home: Overview (numbers + what runs by itself), Activity (log + schedule) and Settings. */
export default async function PluginHome({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ installed?: string; tab?: string }> }) {
  const [{ id }, sp, { store }] = await Promise.all([params, searchParams, requireStore()]);
  const app = await getApp(id);
  if (!app) notFound();
  const installed = store.installedApps.includes(app.id);
  const schema = schemaFor(app);
  const values = resolveSettings(app, store.pluginSettings?.[app.id]);
  const manifest = manifestOf(app.id);
  const automated = !!AUTOMATIONS[app.id];
  const typeInfo = app.kind === "config" && app.pluginType ? PLUGIN_TYPES[app.pluginType] : null;

  const tabs: Tab[] = [...(manifest.overview ? ["overview" as const] : []), ...(automated ? ["activity" as const] : []), "settings"];
  const tab: Tab = sp.installed ? "settings" : tabs.find((t) => t === sp.tab) ?? tabs[0]!;
  // Opening a plugin home also runs any overdue background work, so it never waits on the ticker alone.
  if (installed && automated) after(() => runDueJobs(10).catch((e) => console.error("[plugins] run on page view:", e)));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow={<a href="/dashboard/apps" className="text-teal-700">← Plugins</a>}
        title={<span className="flex flex-wrap items-center gap-3">{app.name}{installed ? <StatusPill tone="ok">Installed</StatusPill> : <StatusPill tone="neutral">Not installed</StatusPill>}</span>}
        subtitle={app.summary}
        actions={installed ? <>
          {manifest.pages?.map((p) => <ButtonLink key={p.href} href={p.href} variant="secondary">{p.label}</ButtonLink>)}
          <ButtonLink href={storeViewUrl(store)} external variant="secondary" icon="eye">View store</ButtonLink>
        </> : undefined} />
      {sp.installed && <Banner tone="ok" icon="check-circle">{app.name} is installed. Review the settings below, then save.</Banner>}
      {!installed && <Banner>Install this plugin from the <a href="/dashboard/apps" className="font-semibold text-teal-700">Plugins page</a> to use it.</Banner>}
      {typeInfo && <p className="text-sm text-muted">{typeInfo.summary}</p>}

      {installed && tabs.length > 1 && (
        <Tabs items={tabs.map((t) => ({ label: t === "overview" ? "Overview" : t === "activity" ? "Activity" : "Settings", href: `/dashboard/apps/${app.id}?tab=${t}`, active: t === tab }))} />
      )}

      {installed && tab === "overview" && <PluginOverview store={store} appId={app.id} settings={values} />}
      {installed && tab === "activity" && <PluginActivityTab store={store} appId={app.id} />}
      {installed && tab === "settings" && <>
        {manifest.pages?.map((p) => (
          <Card key={p.href} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <span><b>{p.label}.</b> <span className="text-muted">{p.blurb}</span></span>
            <ButtonLink href={p.href} variant="secondary">{p.label}</ButtonLink>
          </Card>
        ))}
        {schema.fields.length > 0 && <PluginSettingsForm action={savePluginSettingsAction.bind(null, app.id)} fields={schema.fields} values={values} />}
        {schema.fields.length === 0 && <Card className="p-5 text-sm text-muted">This plugin needs no settings. It works as soon as it is installed.</Card>}
        {app.id === "loyalty-points" && <LoyaltyHelp values={values} />}
      </>}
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
