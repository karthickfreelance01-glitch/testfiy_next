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
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + search);
    if (as === "admin") url.searchParams.set("as", "admin");
    return NextResponse.redirect(url);
  };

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
  matcher: ["/admin/:path*", "/student/:path*", "/exam/:path*", "/payment", "/payment/:path*"],
};
