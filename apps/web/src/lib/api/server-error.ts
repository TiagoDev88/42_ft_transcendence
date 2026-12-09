import { FORM_ERROR_KEY } from "@juno/shared";
import { DatabaseBusyError } from "@/lib/services/retry";

// The answer to a failure that no route maps itself, in our error format
// (docs/api/web_routes.md "Errors", auth D-2), with no detail in the body; the
// detail goes to the server log only. A transaction cancelled at every attempt
// (DatabaseBusyError, retry.ts) is a busy database, not a bug: 503, so the
// client tries again (Tiago's review of #217). Anything else is 500.
// Used by the Product Base routes (#205, #206, #207), so each `catch` is one line.

/**
 * Logs a failure and builds the 5xx answer.
 * @param route - The route, for the log, e.g. "GET /api/me/lists".
 * @param error - What was thrown.
 * @returns 503 `{ "errors": { "_": "Too many requests, try again later" } }` for a
 * {@link DatabaseBusyError}; otherwise 500 `{ "errors": { "_": "Something went wrong" } }`.
 */
export function serverErrorResponse(route: string, error: unknown): Response {
  if (error instanceof DatabaseBusyError) {
    console.warn(`${route} busy:`, error);
    return Response.json(
      { errors: { [FORM_ERROR_KEY]: "Too many requests, try again later" } },
      { status: 503 },
    );
  }
  console.error(`${route} failed:`, error);
  return Response.json({ errors: { [FORM_ERROR_KEY]: "Something went wrong" } }, { status: 500 });
}
