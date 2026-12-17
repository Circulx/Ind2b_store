import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui";
import { Icon, type IconName } from "@/components/ui/icon";
import { cn } from "@/lib/utils/cn";
import { openStoreAction } from "@/actions/store-switch";

/** Button (or text link) that switches to one of the admin's stores and opens a page of it in /dashboard. */
export function OpenStore({ storeId, to = "/dashboard", children, variant, icon, className, label }: {
  storeId: string; to?: string; children: ReactNode; variant?: "primary" | "secondary"; icon?: IconName; className?: string; label?: string;
}) {
  return (
    <form action={openStoreAction} className="contents">
      <input type="hidden" name="storeId" value={storeId} /><input type="hidden" name="to" value={to} />
      <button aria-label={label} className={variant ? buttonClass(variant, "sm", cn("font-sans", className)) : cn("text-left font-sans font-semibold text-teal-700 hover:underline", className)}>
        {icon && <Icon name={icon} size={15} />}{children}
      </button>
    </form>
  );
}
