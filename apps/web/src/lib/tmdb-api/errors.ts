// Errors of the TMDB client (#172). The routes turn each kind into an HTTP
// answer in our error format (docs/api/web_routes.md, "Errors"), so the
// browser never sees TMDB's own status codes.
// No `server-only` here: this file has no token and no request, and the unit
// tests import it.

/**
 * The three kinds of TMDB failure (using_tmdb.md, section 11):
 * - `not_found`: TMDB has no movie with this id → the route answers 404.
 * - `unavailable`: our token was rejected, TMDB failed, timeout, no network
 *   or no token → 502.
 * - `busy`: too many requests (TMDB's rate limit) → 503.
 */
export type TmdbErrorKind = "not_found" | "unavailable" | "busy";

/**
 * An error from the TMDB client. Routes read `kind` to choose the HTTP answer.
 * - `path`: the TMDB path (e.g. "/movie/27205"), never the full URL with its parameters.
 * - `status`: TMDB's HTTP status, or null when no answer arrived (timeout, network).
 */
export class TmdbError extends Error {
  constructor(
    readonly kind: TmdbErrorKind,
    readonly path: string,
    readonly status: number | null,
  ) {
    super(`TMDB ${status ?? "no answer"} on ${path}`);
    this.name = "TmdbError";
  }
}

/**
 * Maps TMDB's HTTP status to our kind of error.
 * @param status - TMDB's HTTP status code.
 * @returns `not_found` for 404, `busy` for 429, `unavailable` for anything
 * else (5xx: TMDB failed; 400: a bug in our request; 401: our token, not the
 * user's, so never a 401 to the browser, which would mean "you are not
 * logged in").
 */
export function errorKindFromStatus(status: number): TmdbErrorKind {
  if (status === 404) return "not_found";
  if (status === 429) return "busy";
  return "unavailable";
}
