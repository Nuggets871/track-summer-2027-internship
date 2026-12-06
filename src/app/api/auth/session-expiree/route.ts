import { NextResponse } from "next/server";
import { getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";

/**
 * Clears a session cookie that no longer matches a session, then opens the
 * sign-in screen (see signInPath in src/lib/auth/dal.ts).
 *
 * It lives under /api so the proxy, which only checks that a cookie exists,
 * does not bounce it. A cookie that still matches a valid session is left
 * alone and the visitor goes home: a link to this route cannot sign anyone
 * out.
 *
 * The Location header is relative on purpose. Behind Tailscale Serve the
 * request URL carries the local address of the dev server, which the browser
 * cannot reach.
 */
export async function GET() {
  const user = await getSessionUser();
  const response = new NextResponse(null, { status: 307, headers: { Location: user ? "/" : "/connexion" } });
  if (!user) response.cookies.delete(SESSION_COOKIE);
  return response;
}
