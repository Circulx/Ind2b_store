import type { Store } from "@/lib/types";

/** What shoppers see while a store is not launched yet: name, a short note and a "tell me when you open" sign-up. */
export function ComingSoon({ store, base }: { store: Store; base: string }) {
  const field = { borderColor: "var(--store-border)", borderRadius: "var(--store-radius)", background: "var(--store-surface)", color: "var(--store-text)" };
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 py-16 text-center" style={{ background: "var(--store-bg)", color: "var(--store-text)" }}>
      {store.logo?.url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={store.logo.url} alt={store.name} className="h-14 w-auto max-w-[240px] object-contain" />
        : <p className="text-2xl font-bold" style={{ fontFamily: "var(--store-font)" }}>{store.name}</p>}
      <h1 className="text-4xl font-semibold" style={{ fontFamily: "var(--store-font)" }}>Opening soon</h1>
      <p className="max-w-md" style={{ color: "var(--store-muted)" }}>We&apos;re getting {store.name} ready. Leave your email and we&apos;ll tell you when we open.</p>
      <form action={`${base}/api/subscribe`} method="post" className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
        <label htmlFor="soon-email" className="sr-only">Email</label>
        <input id="soon-email" name="email" type="email" required maxLength={254} placeholder="you@example.com" autoComplete="email" className="h-12 flex-1 border px-4" style={field} />
        <button className="h-12 px-6 font-semibold" style={{ background: "var(--store-primary)", color: "var(--store-on-primary)", borderRadius: "var(--store-radius)" }}>Notify me</button>
      </form>
      <p id="subscribed" className="hidden text-sm font-semibold target:block" role="status">Thanks! We&apos;ll email you when we open.</p>
      <p id="subscribe-error" className="hidden text-sm target:block" role="status" style={{ color: "var(--store-muted)" }}>That didn&apos;t work. Check the email address and try again later.</p>
      {store.settings.email && <p className="text-sm" style={{ color: "var(--store-muted)" }}>Questions? <a href={`mailto:${store.settings.email}`} className="underline">{store.settings.email}</a></p>}
    </main>
  );
}
