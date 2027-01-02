"use client";

import { useActionState } from "react";
import type { TrackOrderState } from "@/actions/storefront";

export function TrackOrderForm({ action, base }: { action: (prev: TrackOrderState, fd: FormData) => Promise<TrackOrderState>; base: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-card border border-line bg-white p-6">
      <p className="text-sm text-muted">Enter the email you used at checkout and your order number (for example <span className="font-mono">1042</span>).</p>
      {state.errors?.form && <p role="alert" className="rounded-control bg-bad-50 px-3 py-2 text-sm text-bad">{state.errors.form}</p>}
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Email</span>
        <input name="email" type="email" required defaultValue={state.values?.email} className="h-11 rounded-control border border-control px-3" autoComplete="email" />
        {state.errors?.email && <span className="text-xs text-bad">{state.errors.email}</span>}
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Order number</span>
        <input name="orderNumber" inputMode="numeric" required defaultValue={state.values?.orderNumber} placeholder="1042" className="h-11 rounded-control border border-control px-3 font-mono" />
        {state.errors?.orderNumber && <span className="text-xs text-bad">{state.errors.orderNumber}</span>}
      </label>
      <button type="submit" disabled={pending} className="h-11 rounded-control font-semibold text-white" style={{ background: "var(--store-primary)" }}>
        {pending ? "Looking up…" : "Find order"}
      </button>
      <p className="text-xs text-muted">Just placed an order? Check your inbox for a confirmation email with a direct link. <a href={`${base}/account/login`} className="underline">Sign in</a> to see all your orders.</p>
    </form>
  );
}