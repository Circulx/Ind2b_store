import type { Metadata } from "next";
import { resolveStore } from "@/lib/storefront";
import { trackOrderAction } from "@/actions/storefront";
import { TrackOrderForm } from "@/components/storefront/track-order-form";

export const metadata: Metadata = { title: "Track order", robots: { index: false } };

export default async function TrackOrder({ params }: { params: Promise<{ store: string }> }) {
  const { store: slug } = await params;
  const { store, base } = await resolveStore(slug);
  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 px-5 py-14">
      <div>
        <h1 className="text-3xl font-semibold text-ink" style={{ fontFamily: "var(--store-font)" }}>Track your order</h1>
        <p className="mt-2 text-sm text-muted">See status and tracking for orders from {store.name}.</p>
      </div>
      <TrackOrderForm action={trackOrderAction.bind(null, slug)} base={base} />
    </div>
  );
}