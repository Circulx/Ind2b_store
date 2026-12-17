"use client";

import { useActionState } from "react";
import { Button, Field, Input } from "@/components/ui";
import type { FormState } from "@/actions/dashboard";
import type { OrderShipping } from "@/lib/types";

/** Shiprocket plugin: courier and tracking number for an order. Shown to the shopper on their order page. */
export function ShippingForm({ action, current, defaultCourier }: { action: (prev: FormState, fd: FormData) => Promise<FormState>; current?: OrderShipping; defaultCourier: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <Field label="Courier" htmlFor="courier" error={fe.courier}><Input id="courier" name="courier" required maxLength={40} defaultValue={current?.courier ?? defaultCourier} placeholder="Delhivery, Blue Dart…" /></Field>
      <Field label="Tracking number" htmlFor="trackingId" error={fe.trackingId}><Input id="trackingId" name="trackingId" mono required maxLength={60} defaultValue={current?.trackingId} /></Field>
      {state?.error && !Object.keys(fe).length && <p role="alert" className="text-xs text-bad">{state.error}</p>}
      {state?.ok && <p role="status" className="text-xs text-ok">Saved. The customer sees this on their order page.</p>}
      <div><Button size="sm" disabled={pending}>{pending ? "Saving…" : current ? "Update tracking" : "Save tracking"}</Button></div>
    </form>
  );
}
