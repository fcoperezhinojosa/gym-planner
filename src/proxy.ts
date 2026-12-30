import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "./lib/session";

const AUTH_PAGES = ["/login", "/registro"];

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname === "/boot" || pathname === "/landing" || pathname.startsWith("/landing/")) {
    return NextResponse.next();
  }
  const isAuthPage = AUTH_PAGES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (isAuthPage && searchParams.has("expired")) {
    const res = NextResponse.redirect(new URL(pathname, request.url));
    res.cookies.delete(SESSION_COOKIE);
    return res;
  }
  const uid = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!uid && pathname === "/") {
    return NextResponse.rewrite(new URL("/landing", request.url));
  }
  if (!uid && !isAuthPage) return NextResponse.redirect(new URL("/login", request.url));
  if (uid && isAuthPage) return NextResponse.redirect(new URL("/", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/|api/|favicon.ico|icon|manifest.webmanifest|sw.js|exercises-3d/|licenses/|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
