import { NextRequest, NextResponse } from "next/server";

const STATIC_ASSET_RE = /\.(?:jpg|jpeg|png|gif|webp|svg|ico|woff|woff2)$/i;

function buildCsp(nonce: string): string {
  return [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://simas.kemenag.go.id https://*.kemenag.go.id https://*.googleusercontent.com",
    "font-src 'self' data:",
    "connect-src 'self' https://nominatim.openstreetmap.org https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

function withCsp(req: NextRequest, nonce: string): NextResponse {
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  // Next.js reads this request header to attach the nonce to its inline scripts.
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  const headerKey =
    process.env.CSP_MODE === "report-only"
      ? "Content-Security-Policy-Report-Only"
      : "Content-Security-Policy";
  response.headers.set(headerKey, csp);
  return response;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/images/") ||
    STATIC_ASSET_RE.test(pathname) ||
    pathname === "/robots.txt" ||
    pathname === "/icon.svg" ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  // Jika sudah punya cookie sesi dan akses /login, arahkan ke beranda
  if (pathname === "/login") {
    const hasSession =
      Boolean(req.cookies.get("__Host-jc_session")?.value) ||
      Boolean(req.cookies.get("jc_session")?.value);
    if (hasSession) {
      return NextResponse.redirect(new URL("/", req.url));
    }
    return withCsp(req, crypto.randomUUID().replace(/-/g, ""));
  }

  const hasSession =
    Boolean(req.cookies.get("__Host-jc_session")?.value) ||
    Boolean(req.cookies.get("jc_session")?.value);

  if (!hasSession) {
    const loginUrl = new URL("/login", req.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return withCsp(req, crypto.randomUUID().replace(/-/g, ""));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
