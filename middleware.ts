import { NextRequest, NextResponse } from "next/server";

const PUBLIC_PATHS = ["/login", "/robots.txt", "/icon.svg", "/favicon.ico"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  ) {
    // Jika sudah punya cookie sesi dan akses /login, arahkan ke beranda
    if (pathname === "/login") {
      const hasSession =
        Boolean(req.cookies.get("__Host-jc_session")?.value) ||
        Boolean(req.cookies.get("jc_session")?.value);
      if (hasSession) {
        return NextResponse.redirect(new URL("/", req.url));
      }
    }
    return NextResponse.next();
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

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
