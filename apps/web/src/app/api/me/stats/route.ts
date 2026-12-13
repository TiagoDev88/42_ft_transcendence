import { statsQuerySchema, toApiErrors } from "@juno/shared";
import { cookies } from "next/headers";

import { queryParams } from "@/lib/api/query-params";
import { withUser } from "@/lib/api/require-user";
import { serverErrorResponse } from "@/lib/api/server-error";
import { withMetrics } from "@/lib/metrics";
import { getMyStats } from "@/lib/services/stats";
import { resolveTimeZone, TIME_ZONE_COOKIE } from "@/lib/timezone";

// GET /api/me/stats?range=&tz= (#62, docs/api/web_routes.md "My stats"): my
// stats for a period. Always the caller's own: the user comes from the
// session (withUser), and an unknown parameter such as userId is a 400.
// Time zone: ?tz= for API clients, else the cookie the /stats page sets,
// else UTC. withUser answers 401 without a session and adds no-store.

export const GET = withMetrics(
  "/api/me/stats",
  withUser(async (request, user) => {
    const parsed = statsQuerySchema.safeParse(queryParams(request));
    if (!parsed.success) {
      return Response.json(toApiErrors(parsed.error), { status: 400 });
    }
    const timeZone = resolveTimeZone(parsed.data.tz ?? (await cookies()).get(TIME_ZONE_COOKIE)?.value);
    try {
      return Response.json(await getMyStats(user.id, parsed.data.range, timeZone));
    } catch (error) {
      return serverErrorResponse("GET /api/me/stats", error);
    }
  }),
);
