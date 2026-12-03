import type { ReactNode } from "react";
import { Button, Card, Input } from "@/components/ui";
import { Icon } from "@/components/ui/icon";
import { ActionButton, fmtDateTime } from "@/components/superadmin/bits";
import { REVEAL_MINUTES, fingerprint } from "@/lib/security/privacy";
import { hideStoreDataAction, revealStoreDataAction } from "@/actions/superadmin-portal";

/**
 * Merchant data in the super admin portal (server components only).
 * When the store is not revealed, the plain value is never rendered, so it is not in the page's HTML
 * or data sent to the browser: only a lock and a short fingerprint of the value are.
 */
const HINT = "Encrypted merchant data. Open the store and use “Reveal merchant data” (recorded in the audit log).";

export function Sealed({ show, value, kind = "text", children, className }: {
  /** true when this store's data is revealed for the current super admin session */
  show: boolean;
  /** the plain value (used for the fingerprint, and shown when revealed unless children are given) */
  value: unknown;
  /** text: lock + fingerprint · money / number: lock + dots (amounts have no fingerprint) */
  kind?: "text" | "money" | "number";
  children?: ReactNode;
  className?: string;
}) {
  if (show) return <>{children ?? String(value ?? "")}</>;
  return (
    <span title={HINT} className={`inline-flex items-center gap-1 whitespace-nowrap font-mono text-xs text-muted ${className ?? ""}`}>
      <Icon name="lock" size={12} />
      {kind === "text" ? `enc·${fingerprint(value)}` : kind === "money" ? "₹ •••••" : "•••"}
    </span>
  );
}

/** One-line note above lists that contain merchant data. */
export function PrivacyNote({ revealed = 0 }: { revealed?: number }) {
  return (
    <p className="flex items-start gap-2 rounded-control border border-line bg-subtle px-3 py-2.5 text-[13px] text-muted">
      <Icon name="lock" size={15} className="mt-0.5 shrink-0" />
      <span>
        Merchant data is encrypted in this portal. To see one store&apos;s data, open the store and use <b className="text-ink">Reveal merchant data</b> with a reason
        (visible to you only, for {REVEAL_MINUTES} minutes, recorded in the audit log).{revealed > 0 && ` ${revealed} store${revealed === 1 ? " is" : "s are"} revealed for you right now.`}
      </span>
    </p>
  );
}

/** Reveal / hide control for one store (store page and order page). */
export function RevealPanel({ storeId, reveal, back }: { storeId: string; reveal: { reason: string; expiresAt: string } | null; back: string }) {
  if (reveal) {
    return (
      <Card className="flex flex-col gap-2.5 border-[#e9c9a6] bg-saffron-50 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Icon name="eye" size={17} />Merchant data revealed</h2>
        <p className="text-sm text-muted">Visible to you only, until {fmtDateTime(reveal.expiresAt)}. Reason: <span className="text-ink">{reveal.reason}</span></p>
        <ActionButton action={hideStoreDataAction} fields={{ storeId, back }} label="Encrypt again now" icon="lock" className="self-start" />
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Icon name="lock" size={17} />Merchant data is encrypted</h2>
      <p className="text-sm text-muted">
        Products, prices, stock, orders, customers, discount codes, revenue and contact details of this store are hidden.
        Reveal them only when needed (legal request, fraud, a complaint). Visible to you only, for {REVEAL_MINUTES} minutes; the reason is recorded in the audit log.
      </p>
      <form action={revealStoreDataAction} className="flex flex-col gap-2">
        <input type="hidden" name="storeId" value={storeId} /><input type="hidden" name="back" value={back} />
        <Input name="reason" required minLength={10} maxLength={300} placeholder="Reason (at least 10 characters), e.g. fraud report #123" aria-label="Reason for revealing merchant data" />
        <Button variant="secondary" icon="eye" className="self-start">Reveal merchant data</Button>
      </form>
    </Card>
  );
}
