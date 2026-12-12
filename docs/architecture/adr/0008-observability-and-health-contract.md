
# 0008. Observability and health contract

- **Status:** Proposed
- **Date:** 2026-11-24
- **Owner:** Gabriel
- **Related:** #65, #18, #63, ADR-0003, ADR-0004

## Context

The Monitoring module (#18, Major) needs Prometheus to scrape every service, Grafana dashboards and alerting rules. A dashboard can only show metrics that the services expose, and every module owner writes code that should be measured: TMDB calls (Gabriela), the public API (Tiago), sockets and events (Edgar).

If the metrics are added only when the dashboards are built (Sprint 3), every owner has to go back to finished code under deadline pressure. If each owner picks their own names and labels, the dashboards and alerts cannot be written once for all services.

Health endpoints already exist (#57) and are used by the Docker healthchecks. This ADR records them as part of the same contract.

## Decision

### Health endpoints

| Service | Liveness | Readiness |
|---|---|---|
| web | `GET /api/health` | `GET /api/health/ready` |
| realtime | `GET /health` | `GET /health/ready` |

- **Liveness** answers "is the process up?". It never checks a dependency: if it did, a database outage would make Docker restart a healthy `web` in a loop. The Docker healthchecks use liveness.
- **Readiness** answers "can the service do useful work?". It checks dependencies (today: the database for `web`) and returns `503` if one fails. Error details go to the logs, never to the response body.
- Both return the `HealthStatus` type from `@juno/shared` and `Cache-Control: no-store`.

### Metrics endpoints

| Service | Endpoint | Reachable from |
|---|---|---|
| web | `GET /api/metrics` | the Docker networks only |
| realtime | `GET /metrics` | the `backend` network only |

- Library: **`@prometheus-io/client`**, the official Node.js client of the Prometheus project. It is the same code as `prom-client`, which is deprecated and now points to this package.
- Each service has **its own registry** and declares all of its metrics in **one file**: `apps/web/src/lib/metrics.ts` and `apps/realtime/src/metrics.ts`. Owners call the helpers in those files; adding a metric is a PR that changes them (Tech Lead review).
- Default Node.js metrics (CPU, memory, event loop, GC) are collected in both services.
- **Access control:** nginx answers `404` for `/api/metrics` (ADR-0004) and only proxies `/socket.io/` to `realtime`. As a second layer, `web` also answers `404` when the request carries `X-Real-IP`, a header that nginx sets on every proxied request and Prometheus never sends.

### Naming and labels

Prometheus conventions: base units (`_seconds`, `_bytes`), `_total` for counters, snake_case.

- **No service prefix** (`juno_web_...`). Prometheus adds `job` and `instance` labels at scrape time (#63), so the same name in two services is not a conflict, and one query covers both: `sum by (job) (rate(http_requests_total[5m]))`.
- **Every label value must come from a small, fixed set.** Each distinct value creates a new time series in Prometheus memory.
  - `route` is the **route template** written by hand (`/api/titles/[id]`), never `request.url`.
  - **Never** a user id, username, email, API key, IP address or free text in a label. Besides the memory cost, it would copy personal data or secrets into the monitoring stack, where nobody deletes them.
  - Socket.io event names come from `ServerToClientEvents` in `@juno/shared`, never from the name a client sent: a client can emit any string.

### Metric catalogue

| Metric | Type | Labels | Owner | Where |
|---|---|---|---|---|
| `http_requests_total` | counter | `method`, `route`, `status` | Gabriel (helper), route owners (wrap) | web |
| `http_request_duration_seconds` | histogram | `method`, `route`, `status` | Gabriel (helper), route owners (wrap) | web |
| `tmdb_requests_total` | counter | `status` | Gabriela | web |
| `tmdb_request_duration_seconds` | histogram | `status` | Gabriela | web |
| `public_api_requests_total` | counter | `status` | Tiago | web |
| `public_api_rate_limited_total` | counter | — | Tiago | web |
| `socketio_connected_clients` | gauge | — | Gabriel (wiring) | realtime |
| `socketio_events_total` | counter | `event` | Edgar | realtime |

- `status` is the HTTP status code as a string. For TMDB, `error` means that no response arrived (timeout, DNS, connection refused).
- HTTP metrics are recorded by wrapping a route handler: `export const GET = withMetrics("/api/titles/[id]", handler)`.
- `/api/health*` and `/api/metrics` are **not** wrapped: Docker and Prometheus poll them every few seconds, and that traffic would hide the real user traffic.
- `socketio_connected_clients` is read from Socket.io when Prometheus scrapes, instead of being counted up and down on connect and disconnect, so it cannot drift.
- `socketio_events_total` counts events **sent to clients**, once per event (not per recipient socket). `realtime` only sends events: the contract in `docs/realtime/events.md` has no client-to-server events, and chat goes through `web` over HTTP. `countEvent()` only accepts names from `ServerToClientEvents` in `@juno/shared`, so the compiler enforces the label rule above. If client-to-server events are ever added, add a `direction` label with them.

## Alternatives considered

- **A `juno_<service>_` prefix on every metric:** rejected. The `job` label already identifies the service, and the prefix would make the same panel different for each service. The names in #65 already follow this choice.
- **One global middleware (`proxy.ts`) for HTTP metrics:** rejected. It runs before the route handler, so it sees neither the final status nor the full duration.
- **OpenTelemetry SDK with a Prometheus exporter:** viable, and the standard for traces. Rejected for now: more dependencies and configuration for no gain, because the module only asks for metrics. It can be added later without renaming the metrics.
- **Metrics in `packages/shared`:** rejected. That package stays dependency-free (ADR-0001), and each service needs its own registry anyway.
- **A token on the metrics endpoints:** rejected for now. The endpoints are already unreachable from outside, and the labels contain no personal data or secrets by contract. If something else ever joins the `backend` network, revisit it.
  - *Revisited in #68 (Grafana joins `backend`): still rejected.* Grafana already reads every one of these metrics through Prometheus, so a token on `web` would not protect anything from it. From outside, the two existing layers stay (404 at nginx, `X-Real-IP` refused by `web`), and a token would add a secret to rotate and a change to `web` for no gain. Revisit if a service that must **not** see the metrics ever joins `backend`.

## Consequences

- Owners instrument while they build, and the dashboards and alerts of #18 are written once for every service.
- **Pages, Server Components and Server Actions are not counted** in `http_*`: only wrapped route handlers are. API traffic is what the dashboards and alerts need. Page load is checked with the Chrome audit, not with Prometheus.
- A handler that calls `redirect()` or `notFound()` is recorded as `500`, because those functions throw. Route handlers return `Response.redirect()` or a `404` response instead.
- Counters reset to zero when a container restarts. Prometheus handles this in `rate()` and `increase()`, so dashboards must use those functions, not the raw value.
- `web` runs one Node.js process. A cluster or several replicas would need one scrape target per instance, or an aggregating registry.
- `@prometheus-io/client` is loaded with Node's `require` (`serverExternalPackages` in `next.config.ts`), and the metrics live on `globalThis`. Without that, `next dev` hot reload throws "metric already registered", and different route bundles would each count into their own copy.
