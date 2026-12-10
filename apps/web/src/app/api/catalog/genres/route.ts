import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { withMetrics } from "@/lib/metrics";
import { TmdbError } from "@/lib/tmdb-api/errors";
import { cachedGetGenres } from "@/lib/tmdb-api/cached";
import { tmdbErrorResponse } from "@/lib/tmdb-api/http-errors";

// GET /api/catalog/genres (#218, docs/api/web_routes.md "Catalog"): TMDB's
// movie genres, for the Explore filter. Cached for days, so TMDB is asked
// about once a day. Not personal, but behind the session like every catalog route.

export const GET = withMetrics(
  "/api/catalog/genres",
  withUser(async () => {
    try {
      return Response.json(await cachedGetGenres());
    } catch (error) {
      if (error instanceof TmdbError) {
        return tmdbErrorResponse(error);
      }
      return serverErrorResponse("GET /api/catalog/genres", error);
    }
  }),
);
