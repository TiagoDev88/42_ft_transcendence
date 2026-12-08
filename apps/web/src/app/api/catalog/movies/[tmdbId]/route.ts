import { toApiErrors } from "@juno/shared";
import * as z from "zod";
import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { tmdbIdParamSchema } from "@/lib/api/tmdb-id-param";
import { withMetrics } from "@/lib/metrics";
import { getMovieDetails } from "@/lib/services/movie-page";
import { TmdbError } from "@/lib/tmdb-api/errors";
import { tmdbErrorResponse } from "@/lib/tmdb-api/http-errors";

// GET /api/catalog/movies/{tmdbId} (#205, docs/api/web_routes.md): the movie
// page. The logic is in `getMovieDetails`, shared with the Public API (#47);
// this route only validates the path, calls it and turns errors into answers:
// TMDB errors → 404, 502 or 503; anything else → 500.

type RouteContext = { params: Promise<{ tmdbId: string }> };

/** The path parameters, in an object so a 400 names the field: `{ "errors": { "tmdbId": ... } }`. */
const paramsSchema = z.object({ tmdbId: tmdbIdParamSchema });

export const GET = withMetrics(
  "/api/catalog/movies/[tmdbId]",
  withUser<RouteContext>(async (_req, user, ctx) => {
    try {
      const parsed = paramsSchema.safeParse(await ctx.params);
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }
      return Response.json(await getMovieDetails(user.id, parsed.data.tmdbId));
    } catch (error) {
      if (error instanceof TmdbError) {
        return tmdbErrorResponse(error);
      }
      return serverErrorResponse("GET /api/catalog/movies/[tmdbId]", error);
    }
  }),
);
