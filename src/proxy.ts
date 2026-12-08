import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Optimistic guard, not a security boundary.
 *
 * It only checks that a session cookie is present, so a signed-out visitor is
 * sent to the sign-in screen before any page renders. It deliberately does not
 * touch the database: Proxy runs on every request, including prefetches, and
 * the real check happens in the data access layer (src/lib/auth/dal.ts), which
 * every page, action and route handler goes through.
 */

const PUBLIC_PATHS = ["/connexion", "/inscription", "/mot-de-passe-oublie", "/nouveau-mot-de-passe", "/verifier-email", "/reprendre-compte"];

const SESSION_COOKIE = "sc_session";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  if (!hasSession && !isPublic) {
    const url = new URL("/connexion", request.url);
    if (pathname !== "/") url.searchParams.set("suite", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  // No "cookie present on /connexion or /inscription, go to /" rule here: the
  // cookie may name a session that no longer exists, and the page behind /
  // would send it straight back to /connexion, a redirect loop. Those two
  // pages check the real session themselves (optionalUser) before leaving.

  return NextResponse.next();
}

export const config = {
  // Everything except the MCP endpoint (its own token), API routes (they
  // check the session themselves and answer JSON), and static assets.
  matcher: ["/((?!api|mcp|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)"],
};
