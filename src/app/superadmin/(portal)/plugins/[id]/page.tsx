import { notFound } from "next/navigation";
import { findApp, listAllStores } from "@/lib/services";
import { PageHeader, StatusPill } from "@/components/ui";
import { PluginForm } from "@/components/superadmin/plugin-form";
import { requireSuperAdminPortal } from "@/lib/portals/superadmin";
import { updatePluginAction } from "@/actions/superadmin-portal";

export const metadata = { title: "Edit plugin" };

export default async function EditPlugin({ params }: { params: Promise<{ id: string }> }) {
  const [, { id }] = await Promise.all([requireSuperAdminPortal(), params]);
  const app = await findApp(id);
  if (!app) notFound();
  const installs = (await listAllStores()).filter((s) => s.installedApps.includes(app.id)).length;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow={<a href="/superadmin/plugins" className="text-teal-700">← Plugins</a>}
        title={<span className="flex flex-wrap items-center gap-3">{app.name}<StatusPill tone={app.status === "published" ? "ok" : "warn"}>{app.status.replace("_", " ")}</StatusPill></span>}
        subtitle={`${installs} store${installs === 1 ? "" : "s"} use this plugin. Changes apply to them straight away.`} />
      <PluginForm action={updatePluginAction.bind(null, app.id)} app={app} />
    </div>
  );
}
