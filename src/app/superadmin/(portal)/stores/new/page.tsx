import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { ROLE_LABEL } from "@/components/admin/roles";
import { CreateStoreForm } from "@/components/superadmin/forms";
import { listPlans, listTemplates, listUsers } from "@/lib/services";
import { requireSuperAdminPortal } from "@/lib/portals/superadmin";

export const metadata = { title: "Create store" };

/** Super admin: create a store and give it to an admin or merchant. */
export default async function NewStore({ searchParams }: { searchParams: Promise<{ owner?: string }> }) {
  const [, sp] = await Promise.all([requireSuperAdminPortal(), searchParams]);
  const [admins, merchants, templates, plans] = await Promise.all([
    listUsers(1000, { role: "admin", status: "active" }), listUsers(1000, { role: "merchant", status: "active" }), listTemplates(), listPlans(),
  ]);
  const owners = [...admins, ...merchants].map((u) => ({ id: u.id, label: `${u.name} · ${u.email} (${ROLE_LABEL[u.role].label})` }));
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow={<Link href="/superadmin/stores" className="text-teal-700">← Stores</Link>} title="Create store" subtitle="The owner gets the store in their console straight away and is the only one who can manage it." />
      <CreateStoreForm owners={owners} templates={templates.map((t) => ({ id: t.id, name: t.name }))} plans={plans.map((p) => ({ id: p.id, name: p.name }))}
        rootDomain={process.env.ROOT_DOMAIN || "ind2b.com"} initialOwner={owners.some((o) => o.id === sp.owner) ? sp.owner : undefined} />
    </div>
  );
}
