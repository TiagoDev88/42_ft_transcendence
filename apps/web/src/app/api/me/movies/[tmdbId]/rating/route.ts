import { ratingValueSchema, toApiErrors } from "@juno/shared";
import * as z from "zod";
import { bodyFields } from "@/lib/api/body-fields";
import { readJsonBody } from "@/lib/api/read-json-body";
import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { tmdbIdParamSchema } from "@/lib/api/tmdb-id-param";
import { withMetrics } from "@/lib/metrics";
import { RatingError, rateMovie, removeRating, type RatingErrorKind } from "@/lib/services/ratings";

// PUT and DELETE /api/me/movies/{tmdbId}/rating (#207, docs/api/web_routes.md
// "My ratings"): set, change or remove my rating of a movie. The rule "rating
// only after watching" lives in the rating service, shared with the Public
// API; these routes validate, call it and turn its errors into answers.

type RouteContext = { params: Promise<{ tmdbId: string }> };

/** The path's `tmdbId`, in an object so a 400 names the field. */
const paramsSchema = z.object({ tmdbId: tmdbIdParamSchema });

/** The path's `tmdbId` and the body's `value`, checked together so a 400 lists every wrong field. */
const rateSchema = z.object({ tmdbId: tmdbIdParamSchema, value: ratingValueSchema });

/**
 * The answer to one kind of rating error, always under the `tmdbId` field:
 * - `status`: the HTTP status code.
 * - `message`: the text from the contract.
 */
type RatingAnswer = {
  status: number;
  message: string;
};

/** The answer to each rating error (web_routes.md, "My ratings"). */
const RATING_ANSWERS: Record<RatingErrorKind, RatingAnswer> = {
  not_watched: { status: 409, message: "Rate a movie after watching it" },
  no_rating: { status: 404, message: "No rating to remove" },
};

export const PUT = withMetrics(
  "/api/me/movies/[tmdbId]/rating",
  withUser<RouteContext>(async (req, user, ctx) => {
    try {
      const body = await readJsonBody(req);
      if (body instanceof Response) {
        return body;
      }
      const { tmdbId } = await ctx.params;

      const parsed = rateSchema.safeParse({ ...bodyFields(body), tmdbId });
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      return Response.json(await rateMovie(user.id, parsed.data.tmdbId, parsed.data.value));
    } catch (error) {
      if (error instanceof RatingError) {
        return ratingErrorResponse(error);
      }
      return serverErrorResponse("PUT /api/me/movies/[tmdbId]/rating", error);
    }
  }),
);

export const DELETE = withMetrics(
  "/api/me/movies/[tmdbId]/rating",
  withUser<RouteContext>(async (_req, user, ctx) => {
    try {
      const parsed = paramsSchema.safeParse(await ctx.params);
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      await removeRating(user.id, parsed.data.tmdbId);
      return new Response(null, { status: 204 });
    } catch (error) {
      if (error instanceof RatingError) {
        return ratingErrorResponse(error);
      }
      return serverErrorResponse("DELETE /api/me/movies/[tmdbId]/rating", error);
    }
  }),
);

/** Builds the answer to a rating error: 409 (not watched) or 404 (no rating). */
function ratingErrorResponse(error: RatingError): Response {
  const answer = RATING_ANSWERS[error.kind];
  return Response.json({ errors: { tmdbId: answer.message } }, { status: answer.status });
}
