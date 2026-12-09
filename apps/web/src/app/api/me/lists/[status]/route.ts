import { listPageSchema, listStatusSchema, toApiErrors } from "@juno/shared";
import * as z from "zod";
import { getListPage } from "@/lib/api/list-items";
import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { withMetrics } from "@/lib/metrics";

// GET /api/me/lists/{status}?page= (#206, docs/api/web_routes.md "My lists"):
// one page of one of my lists, 20 per page, last change first. Reads our
// database only, so it works when TMDB is down. Same page as a profile's list
// and the Public API's (getListPage, #210). Search, genre and sort come with
// Advanced search (#13).

type RouteContext = { params: Promise<{ status: string }> };

/** The path's `status` and the `?page=` (default 1), checked together so a 400 lists every wrong field. */
const inputSchema = z.object({ status: listStatusSchema, page: listPageSchema });

export const GET = withMetrics(
  "/api/me/lists/[status]",
  withUser<RouteContext>(async (req, user, ctx) => {
    try {
      const { status } = await ctx.params;
      const page = new URL(req.url).searchParams.get("page") ?? "1";

      const parsed = inputSchema.safeParse({ status, page });
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      return Response.json(await getListPage(user.id, parsed.data.status, parsed.data.page));
    } catch (error) {
      return serverErrorResponse("GET /api/me/lists/[status]", error);
    }
  }),
);
