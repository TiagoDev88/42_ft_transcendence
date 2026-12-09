import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { withMetrics } from "@/lib/metrics";
import { getListsOverview } from "@/lib/services/lists";

// GET /api/me/lists (#206, docs/api/web_routes.md "My lists"): the summary of
// my lists, for the home page rows, the sidebar and the tabs. Reads our
// database only, so it works when TMDB is down.
// withMetrics counts the request (ADR-0008); withUser answers 401 without a
// session and adds `Cache-Control: no-store` (the answer is personal).

export const GET = withMetrics(
  "/api/me/lists",
  withUser(async (_req, user) => {
    try {
      return Response.json(await getListsOverview(user.id));
    } catch (error) {
      return serverErrorResponse("GET /api/me/lists", error);
    }
  }),
);
