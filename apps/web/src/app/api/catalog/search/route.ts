import { searchQuerySchema, toApiErrors } from "@juno/shared";
import { queryParams } from "@/lib/api/query-params";
import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { withMetrics } from "@/lib/metrics";
import { searchCatalog } from "@/lib/services/catalog";
import { TmdbError } from "@/lib/tmdb-api/errors";
import { tmdbErrorResponse } from "@/lib/tmdb-api/http-errors";

// GET /api/catalog/search?q=&page= (#218, docs/api/web_routes.md "Catalog"):
// Search by name, ordered by TMDB's relevance, with my list and my rating on
// each movie. Takes no filters or sorting: TMDB ignores them on text search,
// so any other parameter is simply not read.

export const GET = withMetrics(
  "/api/catalog/search",
  withUser(async (req, user) => {
    try {
      const parsed = searchQuerySchema.safeParse(queryParams(req));
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }
      return Response.json(await searchCatalog(user.id, parsed.data.q, parsed.data.page));
    } catch (error) {
      if (error instanceof TmdbError) {
        return tmdbErrorResponse(error);
      }
      return serverErrorResponse("GET /api/catalog/search", error);
    }
  }),
);
