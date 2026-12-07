import { FORM_ERROR_KEY } from "@juno/shared";

// The answer to an unexpected failure in a route handler (a bug, the database
// down): 500 in our error format (docs/api/web_routes.md "Errors", auth D-2),
// with no detail in the body. The detail goes to the server log only.
// Used by the Product Base routes (#205, #206, #207), so each `catch` is one line.

/**
 * Logs an unexpected error and builds the 500 answer.
 * @param route - The route, for the log, e.g. "GET /api/me/lists".
 * @param error - What was thrown.
 * @returns 500 `{ "errors": { "_": "Something went wrong" } }`.
 */
export function serverErrorResponse(route: string, error: unknown): Response {
  console.error(`${route} failed:`, error);
  return Response.json({ errors: { [FORM_ERROR_KEY]: "Something went wrong" } }, { status: 500 });
}
