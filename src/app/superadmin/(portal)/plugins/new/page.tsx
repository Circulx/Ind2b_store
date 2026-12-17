import { PageHeader } from "@/components/ui";
import { PluginForm } from "@/components/superadmin/plugin-form";
import { requireSuperAdminPortal } from "@/lib/portals/superadmin";
import { createPluginAction } from "@/actions/superadmin-portal";

export const metadata = { title: "New plugin" };

export default async function NewPlugin() {
  await requireSuperAdminPortal();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow={<a href="/superadmin/plugins" className="text-teal-700">← Plugins</a>} title="New plugin" subtitle="Pick a plugin type, set its preset values and publish it. Merchants can install it straight away, with no code deploy." />
      <PluginForm action={createPluginAction} />
    </div>
  );
}
