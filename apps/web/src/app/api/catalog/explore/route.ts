import { exploreQuerySchema, toApiErrors } from "@juno/shared";
import { queryParams } from "@/lib/api/query-params";
import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { withMetrics } from "@/lib/metrics";
import { exploreCatalog, isKnownGenre } from "@/lib/services/catalog";
import { TmdbError } from "@/lib/tmdb-api/errors";
import { tmdbErrorResponse } from "@/lib/tmdb-api/http-errors";

// GET /api/catalog/explore?genre=&year=&minRating=&sort=&page= (#218,
// docs/api/web_routes.md "Catalog"): Explore, the Advanced search module's
// filters, sorting and pagination, combined in one request, with my list and
// my rating on each movie. Every parameter is optional; the hidden rules of
// each sort order live in the TMDB client.
// A genre that passes the schema must also exist: TMDB would ignore an
// unknown one silently and answer an unfiltered page.

export const GET = withMetrics(
  "/api/catalog/explore",
  withUser(async (req, user) => {
    try {
      const parsed = exploreQuerySchema.safeParse(queryParams(req));
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }
      const { genre } = parsed.data;
      if (genre !== undefined && !(await isKnownGenre(genre))) {
        return Response.json({ errors: { genre: "Unknown genre" } }, { status: 400 });
      }
      return Response.json(await exploreCatalog(user.id, parsed.data));
    } catch (error) {
      if (error instanceof TmdbError) {
        return tmdbErrorResponse(error);
      }
      return serverErrorResponse("GET /api/catalog/explore", error);
    }
  }),
);
