import { isStatusAuthorized, statusUnauthorized } from "@/lib/status-auth";
import { getStatusReport } from "@/lib/status";

// Status of every service as JSON (#61), for the /status page and scripts.
// Same admin login as the page (HTTP Basic). Always 200 when authorised: the
// request itself worked; each service carries its own state.
// Not wrapped in withMetrics (ADR-0008): like /api/health, it is polled, and
// that traffic would hide the real user traffic in the dashboards.
export async function GET(request: Request) {
  if (!isStatusAuthorized(request.headers.get("authorization"))) {
    return statusUnauthorized();
  }
  const report = await getStatusReport();
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
