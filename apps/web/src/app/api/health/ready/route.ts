import { connection } from "next/server";
import type { HealthStatus } from "@juno/shared";
import { checkDatabase } from "@/lib/health";

// Readiness: the service can do useful work (database reachable with the
// configured credentials). Errors are logged server-side, never returned.
export async function GET() {
  await connection();
  const database = await checkDatabase();
  const ok = database === "ok";
  const body: HealthStatus = {
    status: ok ? "ok" : "error",
    service: "web",
    checks: { database },
  };
  return Response.json(body, {
    status: ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
