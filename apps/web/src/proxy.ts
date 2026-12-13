import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

import { isStatusAuthorized, statusUnauthorized } from "@/lib/status-auth";

// Pages anyone can open (no login needed).
const PUBLIC_PATHS = ["/login", "/register", "/terms", "/privacy", "/design-system"];

// Runs before every page (#39). Only an optimistic check: is there a session
// cookie at all? The pages still check the session in the database.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Status page (#61): admin login from .env (HTTP Basic), not a user
  // session. A 401 makes the browser ask for the credentials. The page
  // checks again itself, in case this matcher ever changes.
  if (pathname === "/status") {
    return isStatusAuthorized(request.headers.get("authorization")) ? NextResponse.next() : statusUnauthorized();
  }

  if (PUBLIC_PATHS.includes(pathname)) {
    return NextResponse.next();
  }

  if (!getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // Skip API routes, Next.js files and static files.
  // Also skip internal/: /internal/session (#130) is called by the realtime
  // service, not by a browser. It checks the secret header and the cookie
  // itself and must answer 401, not a redirect to /login.
  // Also skip avatars/: GET /avatars/[file] (#42) is an image, not a page, and
  // next/image's optimizer requests it without the user's cookie. A redirect
  // to /login would make every uploaded avatar fail (500 from /_next/image).
  matcher: ["/((?!api/|internal/|avatars/|_next/|favicon.ico|icon.svg|apple-icon.png|brand/).*)"],
};
