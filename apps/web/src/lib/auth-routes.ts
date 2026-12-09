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
  // OAuth (#126, D-5): the login button asks Better Auth for the provider's
  // URL (POST /sign-in/social, with Better Auth's own Origin check), and the
  // provider sends the browser back to /callback/<id> with ?code=&state=.
  // One exact path per provider, GET only: 42 answers with a redirect
  // (response_mode=query), so POST /callback (form_post) stays closed.
  { method: "POST", path: "/sign-in/social" },
  { method: "GET", path: "/callback/intra42" },
  // Link 42 to my account from Edit profile (#128, D-5): needs a session, and
  // goes through Better Auth's Origin check. 42 comes back to the same callback.
  { method: "POST", path: "/link-social" },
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
