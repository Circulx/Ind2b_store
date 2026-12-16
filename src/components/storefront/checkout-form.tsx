"use client";

import { useActionState, useRef, useState } from "react";
import type { CheckoutState } from "@/actions/storefront";

type Addon = { appId: string; label: string; description: string; pricePaise: number; collectNote: boolean; noteLabel: string };
type Loyalty = { balance: number; points: number; discountPaise: number };
type Contact = { email?: string; phone?: string; name?: string };
type Props = {
  action: (prev: CheckoutState, fd: FormData) => Promise<CheckoutState>; token: string; online: boolean; cod: boolean; states: string[];
  totalPaise: number; defaults?: Record<string, string>;
  /** Paid add-ons from checkout-addon plugins (gift wrap…). */
  addons?: Addon[];
  /** Loyalty Points plugin: signed-in shopper's balance and what they can use now, or "guest" to invite sign-in. */
  loyalty?: Loyalty | "guest" | null;
  /** Abandoned Cart plugin: remembers contact details typed here. */
  captureContact?: (c: Contact) => Promise<void>;
};
const inr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function CheckoutForm({ action, token, online, cod, states, totalPaise, defaults = {}, addons = [], loyalty = null, captureContact }: Props) {
  const [state, formAction, pending] = useActionState<CheckoutState, FormData>(action, {});
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [usePoints, setUsePoints] = useState(false);
  const lastSent = useRef("");
  const addonPaise = addons.reduce((a, x) => a + (picked[x.appId] ? x.pricePaise : 0), 0);
  const pointsPaise = loyalty && loyalty !== "guest" && usePoints ? loyalty.discountPaise : 0;
  const totalLabel = inr(Math.max(0, totalPaise + addonPaise - pointsPaise));
  /** Saves email / phone / name on the cart once they look valid (Abandoned Cart plugin). */
  function remember(form: HTMLFormElement) {
    if (!captureContact) return;
    const get = (n: string) => String(new FormData(form).get(n) ?? "").trim();
    const c: Contact = {};
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(get("email"))) c.email = get("email");
    if (/^(\+91[\s-]?)?[6-9]\d{4}\s?\d{5}$/.test(get("phone"))) c.phone = get("phone");
    if (get("name").length >= 2) c.name = get("name");
    const key = JSON.stringify(c);
    if ((!c.email && !c.phone) || key === lastSent.current) return;
    lastSent.current = key;
    void captureContact(c);
  }
  const e = state.errors ?? {};
  const v = state.values ?? {};
  const input = "h-12 w-full rounded-control border border-control px-3 focus:border-[var(--store-primary)] focus:outline-none";
  const field = (id: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input id={id} name={id} defaultValue={v[id] ?? defaults[id]} aria-invalid={!!e[id]} aria-describedby={e[id] ? `${id}-err` : undefined} className={input} {...props} />
      {e[id] && <span id={`${id}-err`} className="text-xs text-bad">{e[id]}</span>}
    </div>
  );
  const methods = [
    ...(online ? [["upi", "UPI", "Google Pay, PhonePe, Paytm or any UPI app"], ["card", "Debit / credit card", "Visa, Mastercard, RuPay"], ["netbanking", "Net-banking", "All major banks"]] : []),
    ...(cod ? [["cod", "Cash on delivery", "Pay when your order arrives"]] : []),
  ];
  return (
    <form action={formAction} onBlur={(e) => remember(e.currentTarget)} className="flex flex-col gap-6" noValidate>
      <input type="hidden" name="checkoutToken" value={token} />
      {e.form && <p role="alert" className="rounded-card bg-bad-50 p-3 text-sm text-bad">{e.form}</p>}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Contact</h2>
        {field("email", "Email", { type: "email", autoComplete: "email" })}
        {field("phone", "Mobile number", { type: "tel", autoComplete: "tel", placeholder: "98220 41736" })}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Delivery address</h2>
        {field("name", "Full name", { autoComplete: "name" })}
        {field("address", "Address", { autoComplete: "street-address", placeholder: "House no., street, area" })}
        <div className="grid gap-4 sm:grid-cols-3">
          {field("city", "City", { autoComplete: "address-level2" })}
          {field("pincode", "Pincode", { inputMode: "numeric", maxLength: 6, autoComplete: "postal-code" })}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="state" className="text-sm font-medium">State</label>
            <select id="state" name="state" defaultValue={v.state ?? ""} className={input}><option value="" disabled>Choose</option>{states.map((s) => <option key={s}>{s}</option>)}</select>
            {e.state && <span className="text-xs text-bad">{e.state}</span>}
          </div>
        </div>
      </section>
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2 text-lg font-semibold">Payment</legend>
        {methods.map(([val, label, sub], i) => (
          <label key={val} className="flex items-start gap-3 rounded-card border border-line bg-white p-4 has-[:checked]:border-2 has-[:checked]:border-[var(--store-primary)]">
            <input type="radio" name="payment" value={val} defaultChecked={v.payment ? v.payment === val : i === 0} className="mt-1" />
            <span><b className="text-sm">{label}</b><br /><span className="text-xs text-muted">{sub}</span></span>
          </label>
        ))}
        {e.payment && <span className="text-xs text-bad">{e.payment}</span>}
      </fieldset>
      {(addons.length > 0 || loyalty) && (
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2 text-lg font-semibold">Extras</legend>
          {addons.map((a) => (
            <div key={a.appId} className="flex flex-col gap-2 rounded-card border border-line bg-white p-4 has-[input[type=checkbox]:checked]:border-2 has-[input[type=checkbox]:checked]:border-[var(--store-primary)]">
              <label className="flex items-start gap-3">
                <input type="checkbox" name={`addon_${a.appId}`} checked={!!picked[a.appId]} onChange={(e) => setPicked({ ...picked, [a.appId]: e.target.checked })} className="mt-1" />
                <span className="flex-1"><b className="text-sm">{a.label}</b> <span className="font-mono text-sm">+{inr(a.pricePaise)}</span>{a.description && <><br /><span className="text-xs text-muted">{a.description}</span></>}</span>
              </label>
              {a.collectNote && picked[a.appId] && (
                <label className="flex flex-col gap-1 pl-7 text-sm">{a.noteLabel}
                  <textarea name={`addonNote_${a.appId}`} rows={2} maxLength={200} className="w-full rounded-control border border-control p-2.5 focus:border-[var(--store-primary)] focus:outline-none" /></label>
              )}
            </div>
          ))}
          {loyalty === "guest" && <p className="rounded-card border border-line bg-white p-4 text-sm text-muted">Sign in to earn and use loyalty points on this order.</p>}
          {loyalty && loyalty !== "guest" && (
            loyalty.points > 0
              ? <label className="flex items-start gap-3 rounded-card border border-line bg-white p-4 has-[:checked]:border-2 has-[:checked]:border-[var(--store-primary)]">
                  <input type="checkbox" name="useLoyalty" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)} className="mt-1" />
                  <span><b className="text-sm">Use {loyalty.points} loyalty points</b> <span className="font-mono text-sm text-ok">−{inr(loyalty.discountPaise)}</span><br /><span className="text-xs text-muted">You have {loyalty.balance} points.</span></span>
                </label>
              : <p className="rounded-card border border-line bg-white p-4 text-sm text-muted">You have {loyalty.balance} loyalty points. They can be used once you reach the minimum for this order.</p>
          )}
        </fieldset>
      )}
      <button disabled={pending} className="h-14 text-base font-semibold disabled:opacity-60" style={{ background: "var(--store-primary)", color: "var(--store-on-primary)", borderRadius: "var(--store-radius)" }}>
        {pending ? "Placing order…" : `Pay ${totalLabel}`}
      </button>
      <p className="text-center text-xs text-muted">Payments are processed securely by Razorpay. Your card details never reach this store.</p>
    </form>
  );
}
