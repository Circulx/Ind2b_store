import type { Metadata } from "next";
import { AppShell, Eyebrow, Logo } from "@/components/ui";
import { adminNav } from "@/components/admin/nav";
import { platformStats } from "@/lib/services";
<<<<<<< HEAD
import { ownerCounts } from "@/lib/services/owner";
=======
>>>>>>> origin/main
import { requireAdmin } from "@/lib/portals/admin";

export const metadata: Metadata = { title: { default: "Platform admin", template: "%s · IND2B admin" }, robots: { index: false, follow: false } };

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
<<<<<<< HEAD
  const superAdmin = session.role === "superadmin";
  // Admins only ever load figures of their own stores; platform figures are for super admins.
  const own = superAdmin ? null : await ownerCounts(session.userId);
  const stats = superAdmin ? await platformStats() : { kycPending: 0, appsInReview: 0 };
  const nav = adminNav(session.role).map((n) => (n.href === "/admin/kyc" && stats.kycPending ? { ...n, count: stats.kycPending } : n.href === "/admin/apps" && stats.appsInReview ? { ...n, count: stats.appsInReview } : n.href === "/admin/orders" && own?.toFulfil ? { ...n, count: own.toFulfil } : n));
  return (
    <AppShell
      tone="dark"
      brand={<div><Logo dark href="/admin" size={20} /><Eyebrow className="mt-1.5 text-saffron-500">{session.role === "superadmin" ? "Super admin" : "Store admin"}</Eyebrow></div>}
=======
  const stats = await platformStats();
  const nav = adminNav(session.role).map((n) => (n.href === "/admin/kyc" && stats.kycPending ? { ...n, count: stats.kycPending } : n.href === "/admin/apps" && stats.appsInReview ? { ...n, count: stats.appsInReview } : n));
  return (
    <AppShell
      tone="dark"
      brand={<div><Logo dark href="/admin" size={20} /><Eyebrow className="mt-1.5 text-saffron-500">{session.role === "superadmin" ? "Super admin" : "Platform admin"}</Eyebrow></div>}
>>>>>>> origin/main
      nav={nav}
      sidebarFooter={
        <div className="flex items-center gap-2.5 px-2 text-[13px] text-[#e3e8ec]">
          <span className="flex size-8 items-center justify-center rounded-full bg-admin-2 font-semibold">{session.name.split(" ").map((w) => w[0]).join("").slice(0, 2)}</span>
<<<<<<< HEAD
          <span className="flex-1 leading-tight">{session.name}<br /><span className="text-xs text-admin-muted">{session.role === "superadmin" ? "Super admin" : `${own?.stores ?? 0} store${own?.stores === 1 ? "" : "s"}`}</span></span>
=======
          <span className="flex-1 leading-tight">{session.name}<br /><span className="text-xs text-admin-muted">{session.role === "superadmin" ? "Super admin" : "IND2B admin"}</span></span>
>>>>>>> origin/main
          <form action="/logout" method="post"><button className="text-xs text-admin-muted hover:text-white">Sign out</button></form>
        </div>
      }
    >
      {children}
    </AppShell>
  );
}
