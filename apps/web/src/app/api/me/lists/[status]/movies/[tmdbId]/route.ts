import { listStatusSchema, toApiErrors } from "@juno/shared";
import * as z from "zod";
import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { tmdbIdParamSchema } from "@/lib/api/tmdb-id-param";
import { withMetrics } from "@/lib/metrics";
import { ListError, removeFromList } from "@/lib/services/lists";

// DELETE /api/me/lists/{status}/movies/{tmdbId} (#206, docs/api/web_routes.md
// "My lists"): removes a movie from one of my lists, and my rating of it.
// Through the wrong list it answers 404 and removes nothing. Reads and writes
// our database only, so it works when TMDB is down. No live feed event.

type RouteContext = { params: Promise<{ status: string; tmdbId: string }> };

/** The path's `status` and `tmdbId`, checked together so a 400 lists every wrong field. */
const paramsSchema = z.object({ status: listStatusSchema, tmdbId: tmdbIdParamSchema });

export const DELETE = withMetrics(
  "/api/me/lists/[status]/movies/[tmdbId]",
  withUser<RouteContext>(async (_req, user, ctx) => {
    try {
      const parsed = paramsSchema.safeParse(await ctx.params);
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      await removeFromList(user.id, parsed.data.status, parsed.data.tmdbId);
      return new Response(null, { status: 204 });
    } catch (error) {
      if (error instanceof ListError) {
        return Response.json({ errors: { tmdbId: "Movie not in this list" } }, { status: 404 });
      }
      return serverErrorResponse("DELETE /api/me/lists/[status]/movies/[tmdbId]", error);
    }
  }),
);
