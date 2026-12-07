import { listStatusSchema, toApiErrors } from "@juno/shared";
import * as z from "zod";
import { readJsonBody } from "@/lib/api/read-json-body";
import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { withMetrics } from "@/lib/metrics";
import { addToList } from "@/lib/services/lists";
import { TmdbError } from "@/lib/tmdb-api/errors";
import { tmdbErrorResponse } from "@/lib/tmdb-api/http-errors";

// POST /api/me/lists/{status}/movies (#206, docs/api/web_routes.md "My
// lists"): puts a movie in one of my lists, or moves it there. 201 when the
// movie was in none of my lists, 200 when it was moved or already there.
// TMDB is called only when the movie is not stored yet: then a TMDB failure
// answers 404, 502 or 503.
// The body's `tmdbId` is a number, so it uses the same int32 rule as Tiago's
// `tmdbIdSchema` (which reads text from a path); one shared rule for both is
// listed as an improvement.

type RouteContext = { params: Promise<{ status: string }> };

const TMDB_ID_RULE = "Invalid TMDB id";

/** The path's `status` and the body's `tmdbId`, checked together so a 400 lists every wrong field. */
const inputSchema = z.object({
  status: listStatusSchema,
  tmdbId: z.int32({ error: TMDB_ID_RULE }).positive({ error: TMDB_ID_RULE }),
});

export const POST = withMetrics(
  "/api/me/lists/[status]/movies",
  withUser<RouteContext>(async (req, user, ctx) => {
    try {
      const body = await readJsonBody(req);
      if (body instanceof Response) {
        return body;
      }
      const { status } = await ctx.params;

      const parsed = inputSchema.safeParse({ ...bodyFields(body), status });
      if (!parsed.success) {
        return Response.json(toApiErrors(parsed.error), { status: 400 });
      }

      const { item, change } = await addToList(user.id, parsed.data.status, parsed.data.tmdbId);
      return Response.json(item, { status: change === "created" ? 201 : 200 });
    } catch (error) {
      if (error instanceof TmdbError) {
        return tmdbErrorResponse(error);
      }
      return serverErrorResponse("POST /api/me/lists/[status]/movies", error);
    }
  }),
);

/** The body's fields when it is a JSON object; anything else (array, text, null) has none. */
function bodyFields(body: unknown): object {
  return typeof body === "object" && body !== null && !Array.isArray(body) ? body : {};
}
