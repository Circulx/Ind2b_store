import "server-only";
import { requireStaff, requireSuperAdmin as requireSuper } from "@/lib/auth/server";

<<<<<<< HEAD
/**
 * An admin (sees only the stores they own) or a super admin (sees the classic platform console).
 * Pages opened by both must check the role before loading data.
 */
=======
/** Any IND2B staff member (admin or super admin). */
>>>>>>> origin/main
export const requireAdmin = () => requireStaff("/admin/login?next=/admin");
/** Super admins only (complete control of the platform). */
export const requireSuperAdmin = () => requireSuper();

export const storeLink = (slug: string) => {
  const root = process.env.ROOT_DOMAIN;
  return !root || root === "localhost" ? `/store/${slug}` : `https://${slug}.${root}`;
};
