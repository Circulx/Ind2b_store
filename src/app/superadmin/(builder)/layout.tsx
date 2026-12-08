import type { Metadata } from "next";
import { requireSuperAdminPortal } from "@/lib/portals/superadmin";

export const metadata: Metadata = { title: { default: "Template builder", template: "%s · IND2B super admin" }, robots: { index: false, follow: false } };

/** Full-screen builders (no portal shell). Auth is checked here the same way as the portal. */
export default async function BuilderLayout({ children }: { children: React.ReactNode }) {
  await requireSuperAdminPortal();
  return children;
}
