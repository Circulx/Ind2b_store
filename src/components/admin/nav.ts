import type { NavItem } from "@/components/ui";
import type { Role } from "@/lib/types";

<<<<<<< HEAD
/** What an admin sees: only the stores they own and their own account. */
export const STORE_ADMIN_NAV: NavItem[] = [
  { label: "Overview", href: "/admin", icon: "home", exact: true },
  { label: "My stores", href: "/admin/stores", icon: "store" },
  { label: "Orders", href: "/admin/orders", icon: "receipt" },
  { label: "Products", href: "/admin/products", icon: "box" },
  { label: "Customers", href: "/admin/customers", icon: "users" },
  { label: "Account & security", href: "/admin/account", icon: "lock" },
];

/** Classic platform console at /admin: super admins only. */
=======
/** IND2B admin navigation shared by admins and super admins. */
>>>>>>> origin/main
export const ADMIN_NAV: NavItem[] = [
  { label: "Overview", href: "/admin", icon: "home", exact: true },
  { label: "Stores", href: "/admin/stores", icon: "store" },
  { label: "KYC queue", href: "/admin/kyc", icon: "shield" },
  { label: "Templates", href: "/admin/templates", icon: "palette" },
  { label: "Plugin review", href: "/admin/apps", icon: "layers" },
  { label: "Plans & fees", href: "/admin/plans", icon: "rupee" },
  { label: "Account & security", href: "/admin/account", icon: "lock" },
];

<<<<<<< HEAD
/** People and audit pages of the classic console. */
=======
/** Pages only super admins can open. */
>>>>>>> origin/main
export const SUPERADMIN_NAV: NavItem[] = [
  { label: "Users & staff", href: "/admin/users", icon: "users" },
  { label: "Shopper accounts", href: "/admin/customers", icon: "user" },
  { label: "Audit log", href: "/admin/audit", icon: "list" },
];

/** Navigation for the signed-in staff member's role. */
export function adminNav(role: Role): NavItem[] {
<<<<<<< HEAD
  if (role !== "superadmin") return STORE_ADMIN_NAV;
=======
  if (role !== "superadmin") return ADMIN_NAV;
>>>>>>> origin/main
  const account = ADMIN_NAV[ADMIN_NAV.length - 1]!;
  return [...ADMIN_NAV.slice(0, -1), ...SUPERADMIN_NAV, account];
}
