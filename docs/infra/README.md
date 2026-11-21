# JUNO infrastructure: developer guide

How to run JUNO locally, what runs where, and what to do when something breaks.
Owner: Gabriel (Tech Lead / DevOps). Card: #57. Architecture decisions: #56.

---

## 1. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Docker Engine | 24+ | `docker version` |
| Docker Compose **v2 plugin** | 2.20+ | `docker compose version` (with a space) |
| GNU make | any | `make --version` |
| Node.js (only for running lint/build outside Docker) | 26 (see `.nvmrc`) | `node -v` |

**Debian 13 and Ubuntu:** install Docker from the [official Docker apt repository](https://docs.docker.com/engine/install/).
On Ubuntu, avoid the **snap** package: its confinement breaks bind mounts outside `$HOME`, which `make dev` relies on.

**Rootless Docker** (common on shared machines such as the 42 clusters) cannot publish ports below 1024.
That is why the defaults are `HTTPS_PORT=8443` and `HTTP_PORT=8080`. With rootful Docker you may set them to 443/80 in `.env`.

---

## 2. Quick start

```bash
git clone <repo> && cd 42_ft_transcendence
make            # creates .env (with generated secrets), builds, starts, waits until healthy
```

Open **https://localhost:8443**. The first build downloads the images and npm packages, so it needs internet and takes a few minutes.

Then, once:

1. Set `TMDB_READ_ACCESS_TOKEN` in `.env` (ask Gabriela; never commit it). Restart with `make`.
2. Accept the self-signed certificate (section 5).

| Command | What it does |
|---|---|
| `make` / `make up` | Evaluation mode: production builds, everything healthy before it returns |
| `make dev` | Hot reload (section 4) |
| `make down` | Stop; **data is kept** |
| `make logs` / `make logs s=web` | Follow logs |
| `make ps` | Services and health status |
| `make smoke` | End-to-end check of a running stack (same as CI) |
| `make config` | Validate the compose files and `.env` |
| `make clean` | Stop and **delete this project's volumes** (database, certificate) |
| `make re` | `clean` + `make` |

Every target is scoped to the Compose project `juno`. None of them touches other containers, images or volumes on your machine (no `docker system prune`).

---

## 3. What runs where

```text
browser ──https / wss──▶ nginx :443 ──▶ web :3000 ──▶ postgres :5432
           (host :8443)           └──▶ realtime :4000
```

| Service | Image | Role | Reachable from |
|---|---|---|---|
| `nginx` | `infra/nginx` (nginx 1.30, Debian trixie) | TLS, HTTP→HTTPS redirect, routing, security headers | the host (only service with published ports, bound to `127.0.0.1` by default) |
| `web` | `apps/web` (Node 26, Next.js standalone) | Frontend + backend; the **only** service that talks to Postgres | nginx |
| `realtime` | `apps/realtime` (Node 26, Express + Socket.io) | WebSockets at `/socket.io/` | nginx |
| `postgres` | `postgres:18-trixie` | Database, volume `juno_pgdata` | web only |

**Networks**

- `backend` is `internal`: service-to-service traffic only, with **no route to the internet**. Postgres and realtime live only here.
- `edge` carries the published ports. `web` also joins it, because it must call TMDB.

**Routes at the edge (`infra/nginx/templates/default.conf.template`)**

| Path | Goes to | Notes |
|---|---|---|
| `/socket.io/` | realtime | WebSocket upgrade, 75 s read timeout (> Socket.io ping) |
| `/api/metrics`, `/internal/*` | — | **404**: internal-only endpoints, never exposed |
| everything else | web | pages, route handlers, Server Actions, dev hot reload |

**Health endpoints** (contract details come in the observability contract, #18)

| Service | Liveness (Docker healthcheck) | Readiness |
|---|---|---|
| web | `GET /api/health` | `GET /api/health/ready` (checks the database, 503 if down) |
| realtime | `GET /health` | `GET /health/ready` |
| nginx | `GET /nginx-health` | — |

Start order is enforced with health conditions: `postgres` healthy → `web` healthy, `realtime` healthy → `nginx`.
Every service has `restart: unless-stopped`, so the stack comes back after a reboot if the Docker service is enabled (`systemctl is-enabled docker`).

---

## 4. Development mode

```bash
make dev
```

Same nginx, TLS and URL as evaluation mode, so cookies and `wss://` behave the same.
The source is bind-mounted, `web` runs `next dev` and `realtime` runs `tsx watch`.

- **File ownership.** Dev containers run as `DEV_UID:DEV_GID` from `.env` (default `1000:1000`). Run `id -u` to check yours. With **rootless Docker**, set both to `0`: container root maps to your user.
- **Dependencies changed?** Run `make dev` again. `node_modules` lives in anonymous volumes that are recreated from the new image, so host packages (another OS or CPU arch) never leak in.
- **Changes in `packages/shared`** are compiled when the containers start: restart with `make dev`.
- **Hot reload misses changes** (Docker Desktop on macOS/Windows): set `WATCHPACK_POLLING=true` in `.env`.

Outside Docker (faster for lint and type errors):

```bash
npm ci
npm run lint && npm run typecheck && npm run build
```

---

## 5. HTTPS and the self-signed certificate

On first start, nginx generates an ECDSA certificate for `localhost` / `127.0.0.1` (valid 365 days) into the `juno_certs` volume.
It is never committed and never baked into an image. `make clean` deletes it, and a new one is generated on the next start.

**Option A: accept the warning once.** Chrome: *Advanced → Proceed to localhost*. Because web and sockets share one origin, one exception covers both.

**Option B: trust it (no warning, recommended for daily work).**

```bash
docker compose cp nginx:/etc/nginx/certs/cert.pem ./juno-dev.crt
# Chrome / Chromium on Linux read their own NSS store, not /etc/ssl:
certutil -d sql:$HOME/.pki/nssdb -A -t "C,," -n juno-dev -i ./juno-dev.crt   # package: libnss3-tools
rm ./juno-dev.crt
```

Remove it later with `certutil -d sql:$HOME/.pki/nssdb -D -n juno-dev`.

**Scripts and curl** must use HTTPS too (subject requirement). Trust the certificate rather than disabling checks:

```bash
docker compose cp nginx:/etc/nginx/certs/cert.pem /tmp/juno.pem
curl --cacert /tmp/juno.pem https://localhost:8443/api/health
```

`curl -k` works, but it accepts *any* certificate. If you use it in a demo, say why.

TLS policy: TLS 1.2 and 1.3 only. **No HSTS** on purpose: on `localhost`, Chrome would cache it for the whole host and break your other local projects.

---

## 6. Environment variables

- `.env.example` lists every variable, with a comment and an owner. `.env` is git-ignored and created with mode `600`.
- `make env` creates `.env` if it is missing, generates the secrets (64 hex chars from `/dev/urandom`), and **never overwrites** an existing file. When `.env.example` gains a variable, `make env` appends only the missing keys.
- Each container receives **only the variables it needs** (explicit `environment:` blocks in `docker-compose.yml`, no `env_file`). nginx never sees the database password.
- `DATABASE_URL` is built in `docker-compose.yml` from the `POSTGRES_*` values, with the service name `postgres` as host (not `localhost`).
- **Rule:** a new variable = a PR that updates `.env.example` (Tech Lead review via `CODEOWNERS`).
- **Never** put secrets in `NEXT_PUBLIC_*` variables: Next.js inlines them into the JavaScript sent to browsers, at build time.

---

## 7. Continuous integration (`.github/workflows/ci.yml`)

Runs on every pull request to `main` (and on pushes to `main`):

| Job | Checks |
|---|---|
| Lint, typecheck, build | `npm ci`, ESLint, TypeScript, `next build` + realtime build |
| Secret scan | gitleaks over the **whole Git history** |
| Docker stack | `make config`, `make` on a clean runner (the clean-clone test), then `make smoke` |
| Docker dev mode | `make dev`, then web and Socket.io answer through nginx |

`make smoke` (`scripts/smoke/e2e.sh`) checks: HTTP→HTTPS redirect, TLS 1.1 rejected, certificate valid without `-k`, pages and health endpoints, database readiness, `/api/metrics` and `/internal/*` blocked, `wss://` connection with an Origin check, no published Postgres port, no internet from the internal network, and **data persisting across `docker compose down` / `up`**.

---

## 8. Integration points for each owner

| Owner | Where | What to know |
|---|---|---|
| Bruna (frontend) | `apps/web/src/` | Bare scaffold: Next.js 16 App Router, Tailwind v4, no fonts yet. `next/font/google` (D-7) downloads fonts at **build time**, so the Docker build then needs internet. |
| Gabriela (Prisma) | `apps/web/prisma/` | Add `prisma generate` to the `build` stage of `apps/web/Dockerfile` (marked). Migrations should run as a one-shot `migrate` service before `web` starts (`service_completed_successfully`): we set it up together in the schema PR. `DATABASE_URL` is already in `web`'s environment. |
| Edgar (realtime) | `apps/realtime/src/` | Socket.io is served at `/socket.io/` on the **same origin** as the web app (no CORS, no extra port). The client connects with `io({ path: "/socket.io/" })`, with no hard-coded host. The Origin check in `allowRequest` must stay. |
| Tiago (auth, API) | `web` environment | `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (= `PUBLIC_ORIGIN`) are already wired. nginx forwards `Host` with the port and `X-Forwarded-Proto: https`, which Server Actions and secure cookies need. The upload limit is 5 MB (`client_max_body_size`); tell me if avatars need a different limit. |
| Everyone | `packages/shared/` | Cross-service contracts (event names, payload types). Dependency-free until the validation library is chosen (#36). |

---

## 9. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `bind: address already in use` | Another process uses 8443/8080. Change `HTTPS_PORT`/`HTTP_PORT` **and** `PUBLIC_ORIGIN` in `.env`. |
| `permission denied ... port 443` | Rootless Docker with `HTTPS_PORT=443`. Use 8443, or lower `net.ipv4.ip_unprivileged_port_start`. |
| `required variable ... run make env` | `.env` is missing or incomplete. Run `make env`. |
| Socket connects then drops / `websocket error` | `PUBLIC_ORIGIN` does not match the URL in the browser bar (the port counts). |
| "Invalid Server Actions request" | Same cause: the origin seen by Next.js differs from the browser's. |
| `/api/health/ready` returns 503 | Database not reachable or wrong credentials: `make logs s=web` shows the reason. If you changed `POSTGRES_PASSWORD` after the first start, Postgres still has the old one: `make clean` (deletes data) or change it with `ALTER USER`. |
| CSS/JS 404 in production mode | Static assets missing from the image: check the `COPY` of `.next/static` and `public` in `apps/web/Dockerfile`. |
| `EACCES` in `make dev` | `DEV_UID`/`DEV_GID` do not match your user (or use `0` with rootless Docker). |

---

## 10. Security notes

- Only nginx publishes ports, bound to `127.0.0.1` by default (`BIND_ADDRESS`). Set `0.0.0.0` only for tests from other machines: it exposes the app to your network.
- `web` and `realtime` run as the unprivileged `node` user with all Linux capabilities dropped and `no-new-privileges`. Application files in the images are owned by root (read-only for the app).
- nginx overwrites `X-Forwarded-For` (it is the first hop), so clients cannot spoof their IP to the apps.
- Secrets never enter images: `.dockerignore` excludes `.env` and certificates, and secrets are passed only at runtime.
- Secrets committed to Git cannot be truly removed from history. If one leaks, **rotate it** first, then clean up.
