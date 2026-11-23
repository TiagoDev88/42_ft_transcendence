import { connection } from "next/server";
import type { HealthStatus } from "@juno/shared";

// Liveness: the Node process is up and serving requests. Used by the Docker
// healthcheck, so it must stay cheap and must not depend on the database.
export async function GET() {
  // With Cache Components, a GET handler that reads no request data is
  // prerendered at build time. connection() forces it to run per request.
  await connection();
  const body: HealthStatus = { status: "ok", service: "web" };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
