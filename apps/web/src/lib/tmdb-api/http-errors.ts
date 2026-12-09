import { FORM_ERROR_KEY } from "@juno/shared";
import type { TmdbError, TmdbErrorKind } from "./errors";

// TMDB errors → HTTP answers in our error format (#205, docs/api/web_routes.md
// "Errors", auth D-2): `{ "errors": { "<field>": "<message>" } }`, with "_"
// for errors that belong to no field. Used by every route that calls TMDB:
// the movie page (#205), adding a movie to a list (#206), the catalog search,
// explore and genres (#13), and the Public API (#47), so they all answer alike.
// No `server-only`: no token and no request, so the unit tests import it.

/**
 * The HTTP answer to one kind of TMDB error:
 * - `status`: the HTTP status code.
 * - `field`: the key in `errors` (`tmdbId`, or "_" when no field is to blame).
 * - `message`: the text from the contract.
 */
type ErrorAnswer = {
  status: number;
  field: string;
  message: string;
};

/** The answer to each kind of TMDB error (web_routes.md, "Errors"). */
const ANSWERS: Record<TmdbErrorKind, ErrorAnswer> = {
  not_found: { status: 404, field: "tmdbId", message: "Movie not found" },
  unavailable: { status: 502, field: FORM_ERROR_KEY, message: "Catalog unavailable, try again" },
  busy: { status: 503, field: FORM_ERROR_KEY, message: "Too many requests, try again later" },
};

/**
 * Builds the HTTP answer for a TMDB error. The body never says how the server
 * works inside: no TMDB status, URL or token.
 * @param error - The error thrown by the TMDB client.
 * @returns 404 (`tmdbId`), 502 or 503 (`_`), with the contract's message.
 */
export function tmdbErrorResponse(error: TmdbError): Response {
  const answer = ANSWERS[error.kind];
  return Response.json({ errors: { [answer.field]: answer.message } }, { status: answer.status });
}
