import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, bearerToken, verifySession } from "@/lib/auth/session";


const isProd = process.env.NODE_ENV === "production";
const ROOT = (process.env.ROOT_DOMAIN || "ind2b.com").toLowerCase();
/** Host name of a URL or bare host ("https://x.vercel.app/" → "x.vercel.app"); "" when empty or invalid. */
const hostOf = (v?: string) => {
  const s = (v ?? "").trim().toLowerCase();
  if (!s) return "";
  try { return new URL(s.includes("://") ? s : `https://${s}`).hostname; } catch { return ""; }
};
// The platform itself (not a storefront) answers on: ROOT_DOMAIN, www.ROOT_DOMAIN, localhost, the host of APP_URL,
// every host in APP_HOSTS, and Vercel's own deployment addresses, so a fresh deployment never shows "Not found".
const APP_HOSTS = new Set([
  ROOT, `www.${ROOT}`, "localhost", "127.0.0.1",
  hostOf(process.env.APP_URL), hostOf(process.env.VERCEL_URL), hostOf(process.env.VERCEL_BRANCH_URL), hostOf(process.env.VERCEL_PROJECT_PRODUCTION_URL),
  ...(process.env.APP_HOSTS ?? "").split(",").map(hostOf),
].filter(Boolean));
const RESERVED = new Set(["www", "api", "admin", "dashboard", "app", "auth", "cdn", "img", "mail", "static"]);
const IMG_HOSTS = process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_URL ? " https://res.cloudinary.com" : "";

/** Video and map sections embed these players (storefront and the editor preview only). */
const FRAME_HOSTS = "https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://www.google.com https://maps.google.com";

/**
 * `open`: storefront pages let plugin embeds (analytics, ad pixels) send data to their own https servers. Scripts still need the nonce.
 * `frames`: allow the video / map players above in iframes.
 */
function csp(nonce: string, https: boolean, open = false, frames = open) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isProd ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",            // theme colours are applied as inline CSS variables
    `img-src 'self' data: blob:${IMG_HOSTS}${open ? " https:" : ""}`,
    "font-src 'self' data:",
    `connect-src 'self'${open ? " https:" : ""}${isProd ? "" : " ws: wss:"}`,
    `frame-src ${frames ? FRAME_HOSTS : "'none'"}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

function secure(res: NextResponse, policy: string, https = false) {
  res.headers.set("Content-Security-Policy", policy);
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(self)");
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (https) res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  return res;
}

export async function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").split(":")[0]!.toLowerCase();
  const { pathname, search } = req.nextUrl;

  const https = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  const nonce = btoa(crypto.randomUUID());
  const storefront = !APP_HOSTS.has(host) || /^\/store(\/|$)/.test(pathname);
  const policy = csp(nonce, isProd && https, storefront, storefront || /^\/(dashboard\/editor|superadmin\/templates)(\/|$)/.test(pathname));
  // Never trust these from the browser; only this proxy sets them.
  const headers = new Headers(req.headers);
  headers.delete("x-ind2b-base");
  headers.delete("x-ind2b-domain");
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);   // Next.js reads the nonce from here and adds it to its scripts

  /* ---------------- 1. storefront hosts */
  if (!APP_HOSTS.has(host)) {
    let slug: string | null = null;
    for (const root of new Set([ROOT, "localhost"])) {
      if (host.endsWith(`.${root}`)) {
        const sub = host.slice(0, -(root.length + 1));
        if (sub && !sub.includes(".") && !RESERVED.has(sub)) slug = sub;
      }
    }
    // Platform-only areas are never served on a store's hostname.
    if (/^\/(dashboard|admin|superadmin|start|login|signup|logout|forgot-password|store)(\/|$)/.test(pathname) || /^\/api\/(uploads|kyc|auth)(\/|$)/.test(pathname)) {
      return secure(new NextResponse("Not found", { status: 404 }), policy, isProd && https);
    }
    // Uploaded images (local storage) are served from the same path on every host.
    if (pathname.startsWith("/media/")) return secure(NextResponse.next({ request: { headers } }), policy, isProd && https);
    const url = req.nextUrl.clone();
    headers.set("x-ind2b-base", "");
    if (slug) {
      url.pathname = `/store/${slug}${pathname === "/" ? "" : pathname}`;
    } else {
      url.pathname = `/store/_d${pathname === "/" ? "" : pathname}`;
      headers.set("x-ind2b-domain", host);
    }
    return secure(NextResponse.rewrite(url, { request: { headers } }), policy, isProd && https);
  }

  /* ---------------- 2. access control on the platform host */
  const area = /^\/admin\/(login|forgot-password)\/?$/.test(pathname) ? null
    : /^\/superadmin\/(login|forgot-password|logout)\/?$/.test(pathname) ? null
    : /^\/superadmin(\/|$)/.test(pathname) ? "super"
    : /^\/admin(\/|$)/.test(pathname) ? "staff"
    : /^\/(dashboard|start)(\/|$)/.test(pathname) ? "merchant"
    : /^\/api\/uploads(\/|$)/.test(pathname) ? "merchant"
    : /^\/api\/kyc(\/|$)/.test(pathname) ? "any"
    : null;
  if (area) {
    const isApi = pathname.startsWith("/api/");
    const session = (await verifySession(req.cookies.get(SESSION_COOKIE)?.value)) ?? (isApi ? await verifySession(bearerToken(req.headers)) : null);
    const allowed = session && (
      area === "any" ||
      (area === "staff" && (session.role === "admin" || session.role === "superadmin")) ||
      (area === "super" && session.role === "superadmin") ||
      (area === "merchant" && (session.role === "merchant" || session.role === "admin"))   // admins manage the stores they own
    );
    if (!allowed) {
      if (isApi) return secure(NextResponse.json({ error: "unauthorized" }, { status: 401 }), policy, isProd && https);
      // Old URL: merchants install plugins from the store dashboard, not /admin.
      if (session?.role === "merchant" && /^\/admin\/apps(\/|$)/.test(pathname)) {
        return secure(NextResponse.redirect(new URL("/dashboard/apps", req.url)), policy, isProd && https);
      }
      const login = area === "super" ? "/superadmin/login" : area === "staff" ? "/admin/login" : pathname.startsWith("/start") && !session ? "/signup" : "/login";
      const url = new URL(login, req.url);
      url.searchParams.set("next", pathname + search);
      return secure(NextResponse.redirect(url), policy, isProd && https);
    }
  }
  return secure(NextResponse.next({ request: { headers } }), policy, isProd && https);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"] };
