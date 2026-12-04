import { prisma } from "@/lib/prisma";

/**
 * A small fixed-window rate limiter backed by the RateLimitHit table.
 *
 * Sign-up is public, so without this a bot could brute-force passwords or
 * flood an inbox with reset emails. Counters are keyed by what is being
 * protected ("login:<ip>", "reset:<email>"), and old hits are pruned as we go
 * so the table never grows without bound.
 */

export type Limit = { max: number; windowMs: number };

export const LIMITS = {
  /** Sign-in attempts per IP. Generous enough for a typo, tight enough to stop guessing. */
  loginPerIp: { max: 10, windowMs: 15 * 60 * 1000 },
  /** Sign-in attempts per account, so one IP cannot hammer a single email either. */
  loginPerEmail: { max: 10, windowMs: 15 * 60 * 1000 },
  /** New accounts per IP. */
  signupPerIp: { max: 5, windowMs: 60 * 60 * 1000 },
  /** Password-reset emails per address. */
  resetPerEmail: { max: 3, windowMs: 60 * 60 * 1000 },
  /** Verification emails per address. */
  verifyPerEmail: { max: 3, windowMs: 60 * 60 * 1000 },
} satisfies Record<string, Limit>;

/**
 * Records a hit and reports whether the caller is still within the limit.
 * Returns the number of seconds to wait when it is not.
 */
export async function consume(key: string, limit: Limit): Promise<{ allowed: true } | { allowed: false; retryAfter: number }> {
  const now = Date.now();
  const since = new Date(now - limit.windowMs);

  // Prune this key's stale hits, then count what remains.
  const [, hits] = await prisma.$transaction([
    prisma.rateLimitHit.deleteMany({ where: { key, createdAt: { lt: since } } }),
    prisma.rateLimitHit.findMany({
      where: { key, createdAt: { gte: since } },
      select: { createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  if (hits.length >= limit.max) {
    const oldest = hits[0].createdAt.getTime();
    const retryAfter = Math.max(1, Math.ceil((oldest + limit.windowMs - now) / 1000));
    return { allowed: false, retryAfter };
  }

  await prisma.rateLimitHit.create({ data: { key } });
  return { allowed: true };
}

/** Clears a key's hits, e.g. after a successful sign-in. */
export async function clearLimit(key: string): Promise<void> {
  await prisma.rateLimitHit.deleteMany({ where: { key } });
}

/**
 * The client address, taken from the proxy headers Traefik sets. Falls back to
 * a shared bucket when the header is missing, which is stricter, never looser.
 */
export function clientKey(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip")?.trim() || "unknown";
}
