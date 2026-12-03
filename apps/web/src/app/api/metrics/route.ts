import { connection } from "next/server";
import { metrics } from "@/lib/metrics";

// Prometheus scrape endpoint (ADR-0008). Internal only: nginx answers 404 for
// /api/metrics, so only containers on the Docker networks can read it.
export async function GET(request: Request) {
  // Same as the health routes: with Cache Components a GET handler that
  // reads no request data would be prerendered at build time.
  await connection();

  // Defense in depth: nginx sets X-Real-IP on every request it proxies
  // (infra/nginx/snippets/proxy.conf), Prometheus (a direct scrape) does not.
  // If a future nginx change stops blocking this path, the endpoint still
  // refuses traffic from the edge. Not X-Forwarded-For: Next.js fills that
  // one itself with the socket address when it is missing.
  if (request.headers.has("x-real-ip")) {
    return new Response(null, { status: 404 });
  }

  return new Response(await metrics.registry.metrics(), {
    headers: {
      "Content-Type": metrics.registry.contentType,
      "Cache-Control": "no-store",
    },
  });
}
