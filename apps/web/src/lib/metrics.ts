import "server-only";
import {
  Counter,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from "@prometheus-io/client";

// Prometheus metrics for web (ADR-0008). Every metric of this service is
// declared here, so names, labels and units follow one contract. Module
// owners only call the helpers below; a new metric is a PR to this file.
//
// Label rule: every label value must come from a small, fixed set. Never put
// a raw URL, a user id, an email or any user input in a label: each distinct
// value creates a new time series (memory blow-up in Prometheus) and would
// store personal data in the monitoring stack.

type WebMetrics = {
  registry: Registry;
  httpRequests: Counter<"method" | "route" | "status">;
  httpRequestDuration: Histogram<"method" | "route" | "status">;
  tmdbRequests: Counter<"status">;
  tmdbRequestDuration: Histogram<"status">;
  publicApiRequests: Counter<"status">;
  publicApiRateLimited: Counter;
};

function createMetrics(): WebMetrics {
  // Own registry, not the library's global one: only what is declared here
  // is exported, even if a dependency registers metrics of its own.
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  const registers = [registry];

  return {
    registry,
    httpRequests: new Counter({
      name: "http_requests_total",
      help: "HTTP requests handled by route handlers wrapped with withMetrics().",
      labelNames: ["method", "route", "status"] as const,
      registers,
    }),
    httpRequestDuration: new Histogram({
      name: "http_request_duration_seconds",
      help: "Duration of HTTP requests handled by route handlers wrapped with withMetrics().",
      labelNames: ["method", "route", "status"] as const,
      registers,
    }),
    // Owner: Gabriela (TMDB client). status = HTTP status code, or "error"
    // when no response arrived (timeout, DNS, connection refused).
    tmdbRequests: new Counter({
      name: "tmdb_requests_total",
      help: "Requests sent to the TMDB API.",
      labelNames: ["status"] as const,
      registers,
    }),
    tmdbRequestDuration: new Histogram({
      name: "tmdb_request_duration_seconds",
      help: "Duration of requests sent to the TMDB API.",
      labelNames: ["status"] as const,
      registers,
    }),
    // Owner: Tiago (public API). Never label by API key: it is a secret and
    // has unbounded values.
    publicApiRequests: new Counter({
      name: "public_api_requests_total",
      help: "Requests to the public API.",
      labelNames: ["status"] as const,
      registers,
    }),
    publicApiRateLimited: new Counter({
      name: "public_api_rate_limited_total",
      help: "Public API requests rejected by the rate limiter (HTTP 429).",
      registers,
    }),
  };
}

// One instance per process. `next dev` re-evaluates modules on every change,
// and Next.js may load this file from more than one server bundle: without
// globalThis each copy would create its own metrics (or throw "metric already
// registered"), and /api/metrics would show only one of them.
const globalForMetrics = globalThis as typeof globalThis & {
  __junoWebMetrics?: WebMetrics;
};

export const metrics: WebMetrics = (globalForMetrics.__junoWebMetrics ??= createMetrics());

/** Route template as written in the app folder, e.g. "/api/titles/[id]". */
export type RouteTemplate = `/api/${string}`;

type RouteHandler<Context> = (request: Request, context: Context) => Response | Promise<Response>;

/**
 * Wraps a route handler to record http_requests_total and
 * http_request_duration_seconds.
 *
 *   export const GET = withMetrics("/api/titles/[id]", async (request, ctx) => { ... });
 *
 * `route` is the template, written by hand, never request.url: the template
 * keeps one time series per route instead of one per id.
 *
 * Do not wrap /api/health* or /api/metrics: Docker and Prometheus poll them
 * every few seconds, and that traffic would hide the real user traffic.
 */
export function withMetrics<Context>(
  route: RouteTemplate,
  handler: RouteHandler<Context>,
): RouteHandler<Context> {
  return async (request, context) => {
    const method = request.method;
    const stopTimer = metrics.httpRequestDuration.startTimer({ method, route });
    // A handler that throws becomes a 500 response in Next.js, so 500 is the
    // right default. Limitation: redirect() and notFound() also throw, and
    // are recorded as 500 too. Return Response.redirect() / a 404 instead.
    let status = 500;
    try {
      const response = await handler(request, context);
      status = response.status;
      return response;
    } finally {
      stopTimer({ status: String(status) });
      metrics.httpRequests.inc({ method, route, status: String(status) });
    }
  };
}
