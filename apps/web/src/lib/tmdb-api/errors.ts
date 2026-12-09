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
 * A {@link TmdbError} as plain data. A `"use cache"` function cannot pass a
 * class instance to its caller: a thrown TmdbError arrives as a plain Error,
 * and `instanceof TmdbError` fails in the route.
 */
export type TmdbFailure = {
  kind: TmdbErrorKind;
  path: string;
  status: number | null;
};

/** The result of a TMDB call as plain data: the value, or the failure. */
export type TmdbOutcome<T> = { ok: true; value: T } | { ok: false; failure: TmdbFailure };

/**
 * Runs a TMDB call and turns a {@link TmdbError} into data, so the result can
 * leave a `"use cache"` function.
 * @param call - The TMDB call, already started.
 * @returns The value, or the failure.
 * @throws Any error that is not a TmdbError (a bug), unchanged.
 */
export async function settleTmdb<T>(call: Promise<T>): Promise<TmdbOutcome<T>> {
  try {
    return { ok: true, value: await call };
  } catch (error) {
    if (!(error instanceof TmdbError)) throw error;
    return { ok: false, failure: { kind: error.kind, path: error.path, status: error.status } };
  }
}

/**
 * Tells whether a TMDB failure may be gone on the next request, so it must not
 * stay in the cache. A missing movie is TMDB's real answer, not a failure of
 * the service, so it is kept like a success (Tiago's review of #217).
 * @param failure - The failure of a TMDB call.
 * @returns True for `unavailable` and `busy`, false for `not_found`.
 */
export function isTransient(failure: TmdbFailure): boolean {
  return failure.kind !== "not_found";
}

/**
 * The opposite of {@link settleTmdb}, outside the cache: gives back the value,
 * or throws a real TmdbError, so the routes can use `instanceof`.
 * @param outcome - What a cached TMDB function returned.
 * @returns The value of a successful call.
 * @throws {@link TmdbError} with the failure's kind, path and status.
 */
export function unwrapTmdb<T>(outcome: TmdbOutcome<T>): T {
  if (outcome.ok) return outcome.value;
  const { kind, path, status } = outcome.failure;
  throw new TmdbError(kind, path, status);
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
