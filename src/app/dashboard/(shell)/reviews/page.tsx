import { listProducts, listReviews, type Review } from "@/lib/services";
import { Button, Card, PageHeader, StatusPill, Tabs } from "@/components/ui";
import { requireStore } from "@/lib/portals/merchant";
import { reviewAction, reviewReplyAction } from "@/actions/dashboard";
import { ReviewReplyForm } from "@/components/dashboard/review-reply-form";

export const metadata = { title: "Reviews" };

const TONE = { pending: "warn", approved: "ok", rejected: "neutral" } as const;
const Stars = ({ n }: { n: number }) => <span aria-label={`${n} out of 5`} className="text-saffron-600">{"★".repeat(n)}<span className="text-line">{"★".repeat(5 - n)}</span></span>;

export default async function Reviews({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const { store } = await requireStore();
  const filter = (["pending", "approved", "rejected"] as const).find((s) => s === status);
  if (!store.installedApps.includes("product-reviews")) {
    return <div className="flex flex-col gap-5"><PageHeader title="Reviews" /><Card className="p-6 text-sm">Install the <a href="/dashboard/apps" className="font-semibold text-teal-700">Product Reviews</a> plugin to collect reviews.</Card></div>;
  }
  const [all, products] = await Promise.all([listReviews(store.id), listProducts(store.id)]);
  const titles = new Map(products.map((p) => [p.id, p.title]));
  const shown: Review[] = filter ? all.filter((r) => r.status === filter) : all;
  const n = (s: Review["status"]) => all.filter((r) => r.status === s).length;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Reviews" subtitle="Approve the reviews you want on your product pages. Change how new reviews are handled in the plugin settings."
        actions={<>
          <a href="/dashboard/apps/product-reviews" className="text-sm font-semibold text-teal-700">Ratings overview</a>
          <a href="/dashboard/apps/product-reviews?tab=settings" className="text-sm font-semibold text-teal-700">Plugin settings</a>
        </>} />
      <Tabs items={[
        { label: "All", href: "/dashboard/reviews", count: all.length, active: !filter },
        { label: "Waiting", href: "/dashboard/reviews?status=pending", count: n("pending"), active: filter === "pending" },
        { label: "Published", href: "/dashboard/reviews?status=approved", count: n("approved"), active: filter === "approved" },
        { label: "Rejected", href: "/dashboard/reviews?status=rejected", count: n("rejected"), active: filter === "rejected" },
      ]} />
      {shown.length === 0 && <Card className="p-6 text-sm text-muted">No reviews here yet. They appear after shoppers review a product on your store.</Card>}
      <div className="flex flex-col gap-3">
        {shown.map((r) => (
          <Card key={r.id} className="flex flex-col gap-2 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Stars n={r.rating} /> <b>{r.title || "Review"}</b>
              <StatusPill tone={TONE[r.status]}>{r.status === "pending" ? "waiting" : r.status === "approved" ? "published" : "rejected"}</StatusPill>
              {r.verified && <StatusPill tone="teal" dot={false}>Verified buyer</StatusPill>}
            </div>
            {r.body && <p className="whitespace-pre-line text-sm">{r.body}</p>}
            <div className="text-xs text-muted">{r.name} · {titles.get(r.productId) ?? "Deleted product"} · {new Date(r.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</div>
            {r.reply && (
              <div className="rounded-control border-l-2 border-teal-700 bg-teal-100 px-3 py-2 text-sm">
                <div className="text-xs font-semibold text-teal-700">Your reply</div>
                <p className="whitespace-pre-line">{r.reply}</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {r.status !== "approved" && <form action={reviewAction.bind(null, r.id, "approved")}><Button size="sm">Publish</Button></form>}
              {r.status !== "rejected" && <form action={reviewAction.bind(null, r.id, "rejected")}><Button size="sm" variant="secondary">Reject</Button></form>}
              <form action={reviewAction.bind(null, r.id, "delete")}><Button size="sm" variant="danger">Delete</Button></form>
              <ReviewReplyForm action={reviewReplyAction.bind(null, r.id)} reply={r.reply} />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
