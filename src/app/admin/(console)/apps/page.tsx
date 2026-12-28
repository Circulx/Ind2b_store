import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/portals/admin";

/**
 * Plugin review used to live here. It now lives only in the super admin portal.
 * Merchants and store admins install plugins from the store dashboard.
 */
export default async function Apps() {
  const session = await requireAdmin();
  redirect(session.role === "superadmin" ? "/superadmin/plugins" : "/dashboard/apps");
}
