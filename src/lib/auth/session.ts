import { cookies } from "next/headers";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { generateSecret } from "@/lib/auth/password";
import { hashSecret } from "@/lib/auth/tokens";

/**
 * Session storage.
 *
 * The browser holds an opaque random token in an httpOnly cookie; the database
 * holds only its hash. A session slides forward on use, so an active user is
 * never signed out, while an abandoned one expires on its own.
 */

export const SESSION_COOKIE = "sc_session";

const SESSION_DAYS = 30;
/** Only slide the expiry forward once a day, to avoid a write per request. */
const SLIDE_AFTER_MS = 24 * 60 * 60 * 1000;

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  emailVerifiedAt: Date | null;
  passwordHash: string;
  isAdmin: boolean;
  /** Closed by an administrator, or sitting in their bin. Either way the
   * session layer refuses it (see getSessionUser). */
  suspendedAt: Date | null;
  adminDeletedAt: Date | null;
};
function expiryFromNow(): Date {
  return new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}

export async function createSession(userId: string): Promise<void> {
  const secret = generateSecret();
  const expiresAt = expiryFromNow();

  await prisma.session.create({
    data: { tokenHash: hashSecret(secret), userId, expiresAt },
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, secret, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/**
 * Resolves the signed-in user for the current request, or null.
 *
 * Memoised per render pass with React's cache(), so a page that reads the
 * session in several places costs one query. Expired sessions are deleted on
 * sight.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const secret = store.get(SESSION_COOKIE)?.value;
  if (!secret) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSecret(secret) },
    select: {
      id: true,
      expiresAt: true,
      lastSeenAt: true,
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          firstName: true,
          lastName: true,
          emailVerifiedAt: true,
          passwordHash: true,
          isAdmin: true,
          suspendedAt: true,
          adminDeletedAt: true,
        },
      },
    },
  });

  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  // A suspended account, or one an administrator moved to the bin, holds no
  // session: the admin screen deletes them when it acts, and this covers a
  // session minted some other way (a second device, a stale tab).
  if (session.user.suspendedAt || session.user.adminDeletedAt) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  // Slide the expiry forward at most once a day.
  if (Date.now() - session.lastSeenAt.getTime() > SLIDE_AFTER_MS) {
    await prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date(), expiresAt: expiryFromNow() } })
      .catch(() => {});
  }

  return session.user;
});

/** Deletes the current session and clears the cookie. */
export async function destroySession(): Promise<void> {
  const store = await cookies();
  const secret = store.get(SESSION_COOKIE)?.value;
  if (secret) {
    await prisma.session.deleteMany({ where: { tokenHash: hashSecret(secret) } });
  }
  store.delete(SESSION_COOKIE);
}

/** Signs a user out everywhere, e.g. after a password change. */
export async function destroyAllSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}
