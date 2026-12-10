import { listQuerySchema, listStatusSchema, toApiErrors } from "@juno/shared";
import { getListPage } from "@/lib/api/list-items";
import { queryParams } from "@/lib/api/query-params";
import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { withMetrics } from "@/lib/metrics";

// GET /api/me/lists/{status}?q=&genre=&sort=&page= (#206 and #219,
// docs/api/web_routes.md "My lists"): one page of one of my lists, 20 per page,
// with the Advanced search module's search, filter and order. Reads our
// database only, so it works when TMDB is down. Same page as a profile's list
// and the Public API's (getListPage, #210).

type RouteContext = { params: Promise<{ status: string }> };

/** The path's `status` and the query parameters, checked together so a 400 lists every wrong field. */
const inputSchema = listQuerySchema.extend({ status: listStatusSchema });

export const GET = withMetrics(
  "/api/me/lists/[status]",
  withUser<RouteContext>(async (req, user, ctx) => {
    try {
      const { status } = await ctx.params;
      const parsed = inputSchema.safeParse({ ...queryParams(req), status });
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      const { status: list, page, ...search } = parsed.data;
      return Response.json(await getListPage(user.id, list, page, search));
    } catch (error) {
      return serverErrorResponse("GET /api/me/lists/[status]", error);
    }
  }),
);
