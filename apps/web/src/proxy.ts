import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Pages anyone can open (no login needed).
const PUBLIC_PATHS = ["/login", "/register", "/terms", "/privacy", "/design-system"];

// Runs before every page (#39). Only an optimistic check: is there a session
// cookie at all? The pages still check the session in the database.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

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
  matcher: ["/((?!api/|internal/|_next/|favicon.ico|icon.svg|apple-icon.png|brand/).*)"],
};
