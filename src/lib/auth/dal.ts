import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { getSessionUser, SESSION_COOKIE, type SessionUser } from "@/lib/auth/session";
import { currentRequestUser } from "@/lib/auth/request-user";
import { prisma } from "@/lib/prisma";

/**
 * The data access layer.
 *
 * Every page, server action and route handler that touches personal data goes
 * through requireUser(). This is the single place that decides who the current
 * user is, so an id taken from a URL or a form can never widen access: queries
 * are always scoped by the id returned here.
 *
 * Two sources, in this order:
 * - an account bound to the request (the MCP endpoint, see request-user.ts);
 * - the session cookie.
 *
 * Two flavours on purpose:
 * - requireUser() redirects, for pages.
 * - requireUserForAction() throws, for server actions and route handlers,
 *   where a redirect would be a confusing way to report "not signed in".
 */

export class UnauthenticatedError extends Error {
  constructor() {
    super("Vous devez être connecté pour faire cela.");
    this.name = "UnauthenticatedError";
  }
}

export async function requireUser(): Promise<SessionUser> {
  const bound = currentRequestUser();
  if (bound) {
    return {
      id: bound.id,
      email: bound.email,
      name: "",
      firstName: null,
      lastName: null,
      emailVerifiedAt: null,
      passwordHash: "",
      isAdmin: false,
      suspendedAt: null,
      adminDeletedAt: null,
    };
  }
  const user = await getSessionUser();
  if (!user) redirect(await signInPath());
  return user;
}

/** Where a page sends a visitor it cannot identify. */
export const STALE_SESSION_PATH = "/api/auth/session-expiree";

/**
 * The sign-in screen, unless the browser still holds a session cookie.
 *
 * A cookie whose session is gone (expired, closed from another device, or a
 * database that was reset) must be cleared first: the proxy only sees that a
 * cookie is there and sends /connexion back to the home page, which sends it
 * here again, until the browser gives up on too many redirects. A page cannot
 * write cookies, so a route handler outside the proxy clears it and then
 * opens the sign-in screen.
 */
async function signInPath(): Promise<string> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ? STALE_SESSION_PATH : "/connexion";
}

export async function requireUserForAction(): Promise<SessionUser> {
  const bound = currentRequestUser();
  if (bound) {
    return {
      id: bound.id,
      email: bound.email,
      name: "",
      firstName: null,
      lastName: null,
      emailVerifiedAt: null,
      passwordHash: "",
      isAdmin: false,
      suspendedAt: null,
      adminDeletedAt: null,
    };
  }
  const user = await getSessionUser();
  if (!user) throw new UnauthenticatedError();
  return user;
}

/** The signed-in user, or null. For pages that render differently when
 * signed out (the sign-in and sign-up screens themselves). */
export async function optionalUser(): Promise<SessionUser | null> {
  return getSessionUser();
}

/**
 * The admin screen and its actions.
 *
 * `isAdmin` is read from the account row on every request (through the
 * session), never from a cookie, a form field or a query parameter, so there
 * is nothing a caller can tamper with to be let in. A signed-in non-admin
 * gets the ordinary "not found" of a page that does not exist for them,
 * which does not even confirm that /admin is something.
 *
 * The flags are re-read from the database for actions: the session object
 * caches for the render, and an admin demoted in another tab must lose their
 * powers before their next write, not after their next page load.
 */
export class ForbiddenError extends Error {
  constructor() {
    super("Accès réservé aux administrateurs.");
    this.name = "ForbiddenError";
  }
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.isAdmin) notFound();
  return user;
}

export async function requireAdminForAction(): Promise<SessionUser> {
  const user = await requireUserForAction();
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { isAdmin: true, suspendedAt: true, adminDeletedAt: true } });
  if (!row?.isAdmin || row.suspendedAt || row.adminDeletedAt) throw new ForbiddenError();
  return user;
}
