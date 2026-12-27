import "server-only";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env, isProduction } from "@/config/env";
import type { Role } from "./permissions";

/** Password hashing, session tokens (JWT in an httpOnly cookie) and one-time tokens. */

export const SESSION_COOKIE = "neet_session";
const BCRYPT_COST = 12;
const LONG_SESSION_SECONDS = 60 * 60 * 24 * 7; // "Keep me signed in"
const SHORT_SESSION_SECONDS = 60 * 60 * 12;

export interface SessionPayload {
  sub: number;
  role: Role;
  /** Incremented on password change / logout-everywhere to revoke old tokens. */
  tv: number;
}

export const hashPassword = (plain: string) => bcrypt.hash(plain, BCRYPT_COST);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

export function signSession(payload: SessionPayload, remember: boolean): { token: string; maxAge: number } {
  const maxAge = remember ? LONG_SESSION_SECONDS : SHORT_SESSION_SECONDS;
  const token = jwt.sign(payload, env().AUTH_SECRET, { algorithm: "HS256", expiresIn: maxAge });
  return { token, maxAge };
}

export function verifySession(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, env().AUTH_SECRET, { algorithms: ["HS256"] }) as jwt.JwtPayload;
    if (typeof decoded.sub === "undefined" || !decoded.role) return null;
    return { sub: Number(decoded.sub), role: decoded.role as Role, tv: Number(decoded.tv ?? 0) };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(maxAge?: number) {
  return {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax" as const,
    path: "/",
    ...(maxAge ? { maxAge } : {}),
  };
}

/** Random URL-safe token; only its SHA-256 hash is stored in the database. */
export function createOneTimeToken(): { token: string; hash: string } {
  const token = crypto.randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
