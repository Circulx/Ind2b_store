import { NextResponse } from "next/server";
import { resolveStore } from "@/lib/storefront";
import { previewCookie, previewSecondsLeft } from "@/lib/storefront/preview";
import { ipFrom, rateLimit } from "@/lib/security";

/**
 * /preview?t=<token>&to=/products/x: the owner's signed link to a store that is not launched yet.
 * Stores the token in a cookie on this host, then opens the page. Launched stores just open the page.
 */
export async function GET(req: Request, { params }: { params: Promise<{ store: string }> }) {
  const { store, base } = await resolveStore((await params).store, { closedOk: true });
  const q = new URL(req.url).searchParams;
  const to = q.get("to") ?? "/";
  const path = /^\/(?!\/)[\w\-./?=&%]{0,300}$/.test(to) ? to : "/";
  const res = new NextResponse(null, { status: 303, headers: { Location: path === "/" ? base || "/" : `${base}${path}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  if (store.status !== "setup") return res;
  const limit = await rateLimit(`preview:${store.id}:${ipFrom(req.headers)}`, 30, 10 * 60);
  const token = q.get("t");
  const left = limit.ok ? previewSecondsLeft(store.id, token) : 0;
  if (left > 0) {
    res.cookies.set(previewCookie(store.id), token!, { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: left });
  }
  return res;
}
