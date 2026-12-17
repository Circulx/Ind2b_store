import { NextResponse } from "next/server";
import { z } from "zod";
import { backTo, resolveStore } from "@/lib/storefront";
import { ipFrom, isSameOrigin, rateLimit } from "@/lib/security";

/** Storefront contact form — rate-limited; merchant can follow up by email. */
export async function POST(req: Request, { params }: { params: Promise<{ store: string }> }) {
  if (!isSameOrigin(req)) return new NextResponse("Forbidden", { status: 403 });
  const { store, base } = await resolveStore((await params).store);
  const limit = await rateLimit(`contact:${store.id}:${ipFrom(req.headers)}`, 8, 60 * 60);
  if (!limit.ok) {
    return new NextResponse(null, { status: 303, headers: { Location: backTo(req, base, { contact: "limit" }, "contact-form") } });
  }
  const fd = await req.formData();
  const name = z.string().trim().min(1).max(120).safeParse(String(fd.get("name") ?? ""));
  const email = z.email().max(254).safeParse(String(fd.get("email") ?? "").trim());
  const message = z.string().trim().min(2).max(2000).safeParse(String(fd.get("message") ?? ""));
  const ok = name.success && email.success && message.success;
  // Persist lightly via console for now — same pattern as RFQ until a contact inbox exists.
  if (ok) console.info("[contact]", store.id, name.data, email.data, message.data.slice(0, 200));
  return new NextResponse(null, { status: 303, headers: { Location: backTo(req, base, { contact: ok ? "1" : "0" }, "contact-form") } });
}
