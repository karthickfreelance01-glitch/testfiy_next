import jwt from "jsonwebtoken";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic route protection: checks the signed session cookie and role
 * before rendering protected pages. The API re-checks everything (token
 * version, account status, permissions) on every request.
 */

const SESSION_COOKIE = "neet_session";
const ADMIN_ROLES = new Set(["super_admin", "exam_controller", "accounts"]);

function readRole(req: NextRequest): string | null {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const secret = process.env.AUTH_SECRET;
  if (!token || !secret) return null;
  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] }) as jwt.JwtPayload;
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const role = readRole(req);
  const toLogin = (as: "admin" | "student") => {
    const url = new URL(`/${as}`, req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  };

  // The two sign-in pages are open to everyone.
  if (pathname === "/admin" || pathname === "/student") return NextResponse.next();
  // Old /login links and bookmarks still work.
  if (pathname === "/login") {
    const url = new URL(req.nextUrl.searchParams.get("as") === "admin" ? "/admin" : "/student", req.url);
    const next = req.nextUrl.searchParams.get("next");
    if (next) url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith("/admin")) {
    if (!role) return toLogin("admin");
    if (!ADMIN_ROLES.has(role)) return NextResponse.redirect(new URL("/student/dashboard", req.url));
  } else if (pathname.startsWith("/student") || pathname.startsWith("/exam") || pathname === "/payment" || pathname.startsWith("/payment/")) {
    if (!role) return toLogin("student");
    if (ADMIN_ROLES.has(role)) return NextResponse.redirect(new URL("/admin/dashboard", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/login", "/admin/:path*", "/student/:path*", "/exam/:path*", "/payment", "/payment/:path*"],
};
