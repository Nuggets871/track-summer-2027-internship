import { redirect } from "next/navigation";
import { getSessionUser, type SessionUser } from "@/lib/auth/session";
import { currentRequestUser } from "@/lib/auth/request-user";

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
    };
  }
  const user = await getSessionUser();
  if (!user) redirect("/connexion");
  return user;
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
