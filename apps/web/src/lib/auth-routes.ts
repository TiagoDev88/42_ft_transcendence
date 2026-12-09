// Better Auth's HTTP routes are closed by default (#216, auth D-1). Better Auth
// serves dozens of routes under /api/auth/*, but the app calls only the ones
// below over HTTP. Every other path answers 404 before Better Auth runs.
// Our own routes (/api/register, /api/login, /api/me/...) call auth.api.* on the
// server, which does not go through HTTP, so this list does not affect them.

export const AUTH_BASE_PATH = "/api/auth";

type AllowedRoute = { method: string; path: string };

const ALLOWED_AUTH_ROUTES: readonly AllowedRoute[] = [
  // Logout: signOut() in lib/api/auth.ts. Deletes the session and its cookie.
  { method: "POST", path: "/sign-out" },
  // The OAuth bonus (D-5) adds its routes here (/sign-in/social and
  // /callback/:id) with the first provider (#125 or #126), not before.
];

// True when the request may reach Better Auth.
//
// Better Auth's router (better-call) reads `new URL(request.url).pathname`
// and matches it exactly: case-sensitive, with no decoding of %XX, and with
// "//" and a trailing "/" refused. We read the same field of the same Request,
// so the URL parser has already resolved "." and ".." (also "%2e%2e") and
// dropped the query string. Then we compare the whole path as an exact string.
// Any other spelling ("//", "%2F", "%2D", a trailing "/", "SIGN-OUT") is not
// equal, so it gets 404: when in doubt, refuse.
export function isAllowedAuthRoute(method: string, url: string): boolean {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return false;
  }
  return ALLOWED_AUTH_ROUTES.some(
    (route) => route.method === method && pathname === AUTH_BASE_PATH + route.path,
  );
}
