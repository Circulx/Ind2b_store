import { NextResponse, after } from "next/server";
import { z } from "zod";
import { emitPluginEvent } from "@/lib/plugins/runtime";
import { pluginSettingsOf, submitReview } from "@/lib/services";
import { backTo, resolveStore } from "@/lib/storefront";
import { ipFrom, isSameOrigin, rateLimit } from "@/lib/security";

/** Product Reviews plugin: a shopper submits a review from the product page. Rate-limited; the merchant moderates unless auto-approve is on. */
export async function POST(req: Request, { params }: { params: Promise<{ store: string }> }) {
  if (!isSameOrigin(req)) return new NextResponse("Forbidden", { status: 403 });
  const { store, base } = await resolveStore((await params).store);
  const go = (review: string) => new NextResponse(null, { status: 303, headers: { Location: backTo(req, base, { review }, "reviews") } });
  const settings = await pluginSettingsOf(store, "product-reviews");
  if (!settings) return new NextResponse("Not found", { status: 404 });
  const limit = await rateLimit(`review:${store.id}:${ipFrom(req.headers)}`, 5, 60 * 60);
  if (!limit.ok) return go("limit");
  const fd = await req.formData();
  if (String(fd.get("website") ?? "")) return go("sent");                 // honeypot: bots fill the hidden field
  const parsed = z.object({
    productId: z.string().regex(/^pr_[A-Za-z0-9_-]{1,60}$/),
    rating: z.coerce.number().int().min(1).max(5),
    name: z.string().trim().min(2).max(60),
    email: z.string().trim().toLowerCase().max(254).email().or(z.literal("")),
    title: z.string().trim().max(80),
    body: z.string().trim().max(1500),
  }).safeParse({ productId: fd.get("productId"), rating: fd.get("rating"), name: fd.get("name"), email: fd.get("email") ?? "", title: fd.get("title") ?? "", body: fd.get("body") ?? "" });
  if (!parsed.success) return go("invalid");
  if (!parsed.data.title && !parsed.data.body) return go("invalid");
  try {
    const r = await submitReview(store, settings, parsed.data);
    after(() => emitPluginEvent(store, { type: "review.submitted", review: { id: r.id, productId: parsed.data.productId, email: r.email, rating: parsed.data.rating, verified: r.verified } }));
    return go(r.published ? "published" : "sent");
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return go(m === "not_verified" ? "verified" : m === "duplicate" ? "duplicate" : "invalid");
  }
}
