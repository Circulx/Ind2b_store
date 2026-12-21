import type { Review } from "@/lib/types";

const MESSAGES: Record<string, { ok: boolean; text: string }> = {
  sent: { ok: true, text: "Thank you! Your review will appear once the store approves it." },
  published: { ok: true, text: "Thank you! Your review is now live." },
  invalid: { ok: false, text: "Please choose a rating, enter your name and write a few words." },
  limit: { ok: false, text: "Too many reviews from this connection. Please try again later." },
  duplicate: { ok: false, text: "You have already reviewed this product." },
  verified: { ok: false, text: "Only customers who bought this product can review it. Use the email you ordered with." },
};

export const Stars = ({ value, size = 16 }: { value: number; size?: number }) => (
  <span role="img" aria-label={`${value} out of 5 stars`} style={{ fontSize: size, color: "var(--store-accent)", letterSpacing: 1 }}>
    {"★".repeat(Math.round(value))}<span style={{ opacity: 0.25 }}>{"★".repeat(5 - Math.round(value))}</span>
  </span>
);

/** Product Reviews plugin on the product page: summary, approved reviews and the review form. */
export function ReviewsBlock({ base, productId, data, notice, verifiedOnly, storeName }: {
  base: string; productId: string; data: { reviews: Review[]; average: number; count: number }; notice?: string; verifiedOnly: boolean; storeName: string;
}) {
  const msg = notice ? MESSAGES[notice] : undefined;
  const input = "h-11 w-full rounded-control border border-control px-3 focus:border-[var(--store-primary)] focus:outline-none";
  return (
    <section id="reviews" aria-labelledby="reviews-h" className="flex flex-col gap-5 border-t border-line-soft pt-8 md:col-span-2">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="reviews-h" className="text-xl font-semibold" style={{ fontFamily: "var(--store-font)" }}>Customer reviews</h2>
        {data.count > 0 && <span className="flex items-center gap-2 text-sm"><Stars value={data.average} size={18} /><b>{data.average}</b><span className="text-muted">({data.count} review{data.count === 1 ? "" : "s"})</span></span>}
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-card p-3 text-sm ${msg.ok ? "bg-ok-50 text-ok" : "bg-bad-50 text-bad"}`}>{msg.text}</p>}
      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-5">
          {data.reviews.length === 0 && <p className="text-sm text-muted">No reviews yet. Be the first to review this product.</p>}
          {data.reviews.map((r) => (
            <article key={r.id} className="flex flex-col gap-1 border-b border-line-soft pb-5 text-sm">
              <div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} /><b>{r.title}</b></div>
              {r.body && <p className="whitespace-pre-line leading-relaxed">{r.body}</p>}
              <div className="text-xs text-muted">{r.name}{r.verified && <> · <span className="text-ok">Verified buyer</span></>} · {new Date(r.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</div>
              {r.reply && (
                <div className="mt-2 rounded-control border-l-2 border-[var(--store-primary)] bg-black/[0.03] px-3 py-2">
                  <div className="text-xs font-semibold">Reply from {storeName}</div>
                  <p className="whitespace-pre-line leading-relaxed">{r.reply}</p>
                </div>
              )}
            </article>
          ))}
        </div>
        <form method="post" action={`${base}/api/review`} className="flex flex-col gap-3 self-start rounded-card border border-line bg-white p-5 text-sm">
          <h3 className="font-semibold">Write a review</h3>
          <input type="hidden" name="productId" value={productId} />
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 font-medium">Your rating</legend>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="flex h-10 min-w-14 cursor-pointer items-center justify-center rounded-control border border-control px-3 font-semibold focus-within:ring-2 has-[:checked]:border-[var(--store-primary)] has-[:checked]:bg-[var(--store-primary)] has-[:checked]:text-[var(--store-on-primary)]">
                  <input type="radio" name="rating" value={n} required className="sr-only" aria-label={`${n} star${n > 1 ? "s" : ""}`} />{n} ★
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1.5">Name<input name="name" required minLength={2} maxLength={60} autoComplete="name" className={input} /></label>
          <label className="flex flex-col gap-1.5">Email {verifiedOnly ? "" : <span className="text-xs text-muted">(optional, never shown)</span>}<input name="email" type="email" required={verifiedOnly} maxLength={254} autoComplete="email" className={input} /></label>
          <label className="flex flex-col gap-1.5">Headline<input name="title" maxLength={80} className={input} /></label>
          <label className="flex flex-col gap-1.5">Review<textarea name="body" rows={4} maxLength={1500} className="w-full rounded-control border border-control p-3 focus:border-[var(--store-primary)] focus:outline-none" /></label>
          <button className="h-11 font-semibold" style={{ background: "var(--store-primary)", color: "var(--store-on-primary)", borderRadius: "var(--store-radius)" }}>Submit review</button>
        </form>
      </div>
    </section>
  );
}
