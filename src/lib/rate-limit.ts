import "server-only";
import { tooManyRequests } from "./errors";

/**
 * Fixed-window in-memory rate limiter for login / password-reset endpoints.
 * Suitable for a single server process; use Redis for multi-instance deploys.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit = 5, windowMs = 60_000) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit) throw tooManyRequests();
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
  }
}
