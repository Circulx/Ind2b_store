import type { Order } from "@/lib/types";
import { ORDER_STATUS } from "@/lib/types";
import { Icon } from "@/components/ui";

const STEPS: { key: string; label: string; when?: (o: Order) => string | null; active: (o: Order) => boolean; done: (o: Order) => boolean }[] = [
  { key: "placed", label: "Order placed", when: (o) => o.createdAt, active: () => true, done: () => true },
  {
    key: "processing", label: "Processing",
    when: () => null,
    active: (o) => o.status === "unfulfilled",
    done: (o) => o.status !== "unfulfilled" && o.status !== "cancelled",
  },
  {
    key: "shipped", label: "Shipped",
    when: (o) => o.shipping?.shippedAt ?? null,
    active: (o) => !!o.shipping && !["delivered", "returned", "cancelled"].includes(o.status),
    done: (o) => !!o.shipping || ["fulfilled", "delivered", "returned"].includes(o.status),
  },
  {
    key: "delivered", label: "Delivered",
    when: () => null,
    active: (o) => o.status === "fulfilled" || o.status === "delivered",
    done: (o) => o.status === "delivered",
  },
];

export function OrderTimeline({ order }: { order: Order }) {
  if (order.status === "cancelled") {
    return <p className="rounded-control border border-line bg-bad-50 px-4 py-3 text-sm text-bad">This order was cancelled.</p>;
  }
  if (order.status === "returned") {
    return <p className="rounded-control border border-line bg-white px-4 py-3 text-sm">Status: <b>{ORDER_STATUS.returned.label}</b></p>;
  }
  return (
    <ol className="flex flex-col gap-0">
      {STEPS.map((s, i) => {
        const done = s.done(order);
        const active = s.active(order) && !done;
        const when = s.when?.(order) ?? null;
        return (
          <li key={s.key} className="flex gap-3 pb-4 last:pb-0">
            <div className="flex flex-col items-center">
              <span className={`flex size-8 items-center justify-center rounded-full border ${done ? "border-ok bg-ok text-white" : active ? "border-[var(--store-primary)] bg-white text-[var(--store-primary)]" : "border-line bg-white text-muted"}`}>
                <Icon name={done ? "check" : active ? "truck" : "clock"} size={16} />
              </span>
              {i < STEPS.length - 1 && <span className="mt-1 w-px flex-1 bg-line" />}
            </div>
            <div className="min-w-0 pt-1">
              <div className={`text-sm font-semibold ${done || active ? "text-ink" : "text-muted"}`}>{s.label}</div>
              {when && <div className="text-xs text-muted">{new Date(when).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}