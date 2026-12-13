# JUNO infrastructure: developer guide

How to run JUNO locally, what runs where, and what to do when something breaks.
Owner: Gabriel (Tech Lead / DevOps). Cards: #20, #21, #22, #61, #63, #64, #66, #68, #71, #74 (parent #57).
Backups, restore and disaster recovery: [backup-restore.md](backup-restore.md).
Architecture decisions: `docs/architecture/adr/` (ADR-0001 to 0006, proposed in #122).

---

## 1. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Docker Engine | 24+ | `docker version` |
| Docker Compose **v2 plugin** | 2.20+ | `docker compose version` (with a space) |
| GNU make | any | `make --version` |
| curl (for `make smoke`) | any | `curl --version` |
| Node.js (only for running lint/build outside Docker) | 26 (see `.nvmrc`) | `node -v` |

**Debian 13 and Ubuntu:** install Docker from the [official Docker apt repository](https://docs.docker.com/engine/install/).
On Ubuntu, avoid the **snap** package: its confinement breaks bind mounts outside `$HOME`, which `make dev` relies on.

**Rootless Docker** (common on shared machines such as the 42 clusters) cannot publish ports below 1024.
That is why the defaults are `HTTPS_PORT=8443` and `HTTP_PORT=8080`. With rootful Docker you may set them to 443/80 in `.env`.
With rootless Docker, images, volumes and logs live in your home (`~/.local/share/docker`): watch your disk quota.

---

## 2. Quick start

```bash
git clone <repo> && cd 42_ft_transcendence
make
```

`make` creates `.env` (with generated secrets), builds the images, starts everything and returns only when every service is healthy.

Open **<https://localhost:8443>**. Grafana is at **<https://localhost:8443/grafana/>** (user `admin`, password: `grep GRAFANA_ADMIN_PASSWORD .env`). The status page is at **<https://localhost:8443/status>** (user `admin`, password: `grep STATUS_PAGE_PASSWORD .env`). The first build downloads the images and npm packages, so it needs internet and takes a few minutes.

Then, once:

1. Set `TMDB_READ_ACCESS_TOKEN` in `.env` (ask Gabriela; never commit it). Restart with `make`.
2. Accept the self-signed certificate (section 5).
3. Always open the app at `PUBLIC_ORIGIN` (by default `https://localhost:8443`). `https://127.0.0.1:8443` loads too, but it is another origin: Socket.io and Server Actions reject it.

| Command | What it does |
|---|---|
| `make` / `make up` | Evaluation mode: production builds, everything healthy before it returns |
| `make dev` | Hot reload (section 4) |
| `make down` | Stop; **data is kept** |
| `make logs` / `make logs s=web` | Follow logs |
| `make ps` | Services and health status |
| `make smoke` | End-to-end check of a running `make` stack (same as CI). It **restarts the stack** to test persistence |
| `make config` | Validate the compose files and `.env` |
| `make backup` | Take a backup now, into `./backups` ([backup-restore.md](backup-restore.md)) |
| `make restore` / `make restore b=<folder>` | Restore the newest backup, or the one named (asks for confirmation) |
| `make smoke-restore` | Backup → simulated disaster → restore → checks. **Destructive** (same as CI) |
| `make clean` | Stop and **delete this project's volumes** (database, certificate, Prometheus metrics). `./backups` is kept |
| `make re` | `clean` + `make` |
| `make fclean` | `clean` + delete the images **and `./backups`** |
| `make help` | List the targets |
| `make migrate name=<change>` | Dev only: create a migration from schema changes ([Prisma guide](../database/prisma_guide.md)) |
| `make prisma args="<command>"` | Dev only: run a Prisma command in the `web` container, e.g. `args="migrate status"` |
| `make studio` | Dev only: Prisma Studio on `http://127.0.0.1:5555` while it runs (Ctrl+C to stop) |

Every target is scoped to the Compose project `juno`. None of them touches other containers, images or volumes on your machine (no `docker system prune`).

---

## 3. What runs where

```text
browser ──https / wss──▶ nginx :443 ──▶ web :3000 ──▶ postgres :5432
           (host :8443)           └──▶ realtime :4000      ▲
                          migrate (one-shot, before web) ──┘
prometheus :9090 ──scrape──▶ web /api/metrics, realtime /metrics,
                             postgres-exporter :9187 ──▶ postgres (role juno_exporter)
db-roles (one-shot, after postgres): creates/updates juno_exporter
browser ──https──▶ nginx /grafana/ ──▶ grafana :3000 ──query──▶ prometheus :9090
                                                └──read───▶ alertmanager :9093 ◀──alerts── prometheus
backup ──pg_dump (role juno_backup)──▶ postgres;  avatars volume (read-only) ──▶ ./backups on the host
browser ──https + Basic login──▶ nginx /status ──▶ web ──checks──▶ every service, ./backups/.status
restore-db, restore-avatars (one-shots, `make restore` only) ◀──stdin── scripts/restore.sh
```

| Service | Image | Role | Reachable from |
|---|---|---|---|
| `nginx` | `infra/nginx` (nginx 1.30, Debian trixie) | TLS, HTTP→HTTPS redirect, routing, security headers | the host (only service with published ports, bound to `127.0.0.1` by default) |
| `web` | `apps/web` (Node 26, Next.js standalone) | Frontend + backend; the **only** service that talks to Postgres | nginx |
| `realtime` | `apps/realtime` (Node 26, Express + Socket.io) | WebSockets at `/socket.io/` | nginx |
| `postgres` | `postgres:18-trixie` | Database, volume `juno_pgdata` | web and migrate only |
| `migrate` | `apps/web` (target `migrate`) | **One-shot**: `prisma migrate deploy`, then exits. Shows as `Exited (0)` in `make ps`: that is normal | nothing (it only connects to postgres) |
| `db-roles` | `postgres:18-trixie` (psql only) | **One-shot**: runs `infra/postgres/roles.sql`, which creates or updates the roles that are not in the Prisma schema (today `juno_exporter`). `Exited (0)` is normal | nothing (it only connects to postgres) |
| `postgres-exporter` | `postgres-exporter` 0.20.1 | Database metrics for Prometheus, as `juno_exporter` (`pg_monitor`: statistics only, no table data) | Prometheus (`backend` only, no published port) |
| `grafana` | `infra/grafana` (Grafana 13.3) | Dashboards behind a login, served at `/grafana/`. Datasource and dashboards provisioned from the image; **no volume** (section 3, Grafana) | nginx (`backend` only, no published port, no internet) |
| `prometheus` | `infra/prometheus` (Prometheus 3.13 LTS) | Metrics store: scrapes `web`, `realtime`, `postgres-exporter`, `alertmanager` and itself every 15 s; evaluates the alerting rules; keeps 7 days or 512 MB, volume `juno_prometheus-data` | the `backend` network only (no published port; its UI has no login) |
| `backup` | `postgres:18-trixie` + `infra/backup/*.sh` | Backup at start and every 6 h: `pg_dump` as `juno_backup` (`pg_read_all_data`: reads, cannot write) + the avatars, into `./backups` (bind mount, owned by you, `700`/`600`). One version: each backup replaces the previous one; an empty database never replaces a backup with accounts | nothing (`backend` only, no published port) |
| `restore-db`, `restore-avatars` | `postgres:18-trixie` | **One-shots of `make restore`** (profile `restore`, never started by `up`): read the backup on stdin. The database as the owner, in one transaction; the avatars as uid 1000, without network | nothing |
| `alertmanager` | `infra/alertmanager` (Alertmanager 0.34) | Receives the alerts Prometheus fires, groups them; no external receiver; **no volume** (section 3, Alerting) | Prometheus and Grafana (`backend` only, no published port; its UI has no login) |

**Networks**

- `backend` is `internal`: service-to-service traffic only, with **no route to the internet**. Postgres, realtime, Prometheus, Alertmanager, postgres-exporter and Grafana live only here.
- `edge` carries the published ports. `web` also joins it, because it must call TMDB and 42 (the OAuth code-for-token exchange runs on the server).

**Routes at the edge (`infra/nginx/templates/default.conf.template`)**

| Path | Goes to | Notes |
|---|---|---|
| any path over `http://` | — | **301** to `PUBLIC_ORIGIN` + the same path and query. Never to the client's `Host` header, so a forged `Host` cannot redirect elsewhere |
| `/socket.io/` | realtime | WebSocket upgrade, 75 s read timeout (> Socket.io ping) |
| `/grafana/` | grafana | Grafana's own login. URI passed unchanged (Grafana serves from the sub-path). `/grafana` → 301 to `/grafana/` |
| `/api/metrics`, `/internal/*`, `/grafana/metrics` | — | **404**: internal-only endpoints, never exposed |
| `POST /api/register`, `POST /api/messages`, `POST /api/friends/requests` | web | **Rate limited** by nginx (below) |
| everything else | web | pages, route handlers, Server Actions, dev hot reload |

**Rate limits (#196)**

nginx limits the routes that the app does not limit itself:

| Route | Counted per | Rate | Burst (`nodelay`) | Why |
|---|---|---|---|---|
| `POST /api/register` | IP | 30 per minute | 40 | Accounts created by a script, and the password hashing each one costs. The burst covers one full `make smoke-api` run (about 28 accounts) |
| `POST /api/messages` | session | 30 per minute | 20 | Message spam. Fast typing is about one message every 2 s. `GET` (history) is not limited |
| `POST /api/friends/requests` | session | 10 per minute | 10 | Friend request spam |

- With a burst of N, N + 1 requests pass at once, then one more every 60/rate seconds. Over the limit nginx answers **429** itself, in the D-2 format: `{"errors":{"_":"Too many requests. Try again in a minute."}}`, with `Retry-After: 60`, `Cache-Control: no-store` and the security headers.
- **Session** = the value of Better Auth's `__Secure-better-auth.session_token` cookie (no cookie: the IP). A fake cookie gets a bucket of its own, but the app answers 401 before doing any work.
- **One IP for everybody.** The ports are published on `127.0.0.1` through Docker's port proxy (rootful) or the rootless port driver, so nginx sees the same address for every client. A per-IP limit is therefore one limit for the whole deployment: acceptable only for register, with generous values.
- **Not here: login and change password.** The app limits them per email and per user (auth D-1, `lib/api/password-rate-limit.ts`), which is the right key. A per-IP limit in nginx would let one person lock every login at once, and would answer before the app's own 429. The Public API (auth D-3) is also limited in the app, per user.
- A 429 from the app passes through nginx unchanged (`proxy_intercept_errors` is off).
- The access log ends with `rl=PASSED`, `rl=REJECTED` or `rl=-` (route not limited). Rejections are also in the error log, as `warn`, with the zone name.
- The counters live in nginx's memory: `docker compose restart nginx` empties them.
- Kill switch: uncomment `limit_req_dry_run on;` in the template and run `make`. Nothing is blocked, and the log shows `rl=REJECTED_DRY_RUN`.
- Check the running config: `docker compose exec nginx nginx -T | grep limit_req`.
- Test: `scripts/smoke/nginx-rate-limit.sh`, in `make smoke-api`. It does not fill the register bucket, because that would block the other scripts for a minute.

**Health and metrics endpoints** (contract: [ADR-0008](../architecture/adr/0008-observability-and-health-contract.md))

| Service | Liveness (Docker healthcheck) | Readiness | Metrics (internal only) |
|---|---|---|---|
| web | `GET /api/health` | `GET /api/health/ready` (checks the database, 503 if down) | `GET /api/metrics` |
| realtime | `GET /health` | `GET /health/ready` (checks web, 503 if unavailable) | `GET /metrics` |
| nginx | `GET /nginx-health` | — | — |
| backup | `infra/backup/healthcheck.sh`: last backup succeeded and is younger than 2 intervals + 15 min | — | — |

**Status page** (#61, [ADR-0009](../architecture/adr/0009-backups-and-status-page.md)): `/status` (page, refreshes every 30 s) and `/api/status` (JSON), HTTP Basic login with `STATUS_PAGE_USER` / `STATUS_PAGE_PASSWORD` from `.env`. `web` checks each service's liveness over `backend` (2 s timeout), the database, TMDB and the backup status file, and caches the result 15 s. It shows up / down only: no versions, hosts or errors.

To read the metrics by hand (they are not reachable from the host):

```bash
docker compose exec nginx curl -s http://web:3000/api/metrics
docker compose exec nginx curl -s http://realtime:4000/metrics
```

**Prometheus** (#63). Configuration: `infra/prometheus/prometheus.yml`, baked into the image. The build runs `promtool check config`, so an invalid file fails `make`, not the running stack. Each `job_name` becomes the `job` label (`web`, `realtime`, `postgres`, `alertmanager`, `prometheus`). To add a target, add a job to that file and rebuild with `make`. Prometheus has no published port: query it from the `backend` network.

```bash
# Health of every target (up = 1)
docker compose exec nginx curl -sG http://prometheus:9090/api/v1/query --data-urlencode 'query=up'
# Scrape errors, if a target is down
docker compose exec nginx curl -s http://prometheus:9090/api/v1/targets
```

Reloading the config or deleting data over HTTP is disabled on purpose (no `--web.enable-lifecycle`, no `--web.enable-admin-api`). To reset the stored metrics, delete the volume: `docker volume rm juno_prometheus-data` with the stack stopped.

Start order is enforced with health conditions: `postgres` healthy → `migrate` exits 0 → `web` healthy, `realtime` healthy → `nginx`. In parallel: `postgres` healthy → `db-roles` exits 0 → `postgres-exporter`. `backup` starts after `db-roles`, `migrate` and a healthy `web` (web creates the avatars volume with the right owner), and `make` waits for its first backup. `grafana`, `prometheus` and `alertmanager` start independently: nginx does not wait for Grafana, so a monitoring problem never keeps the app down (`/grafana/` answers 502 until Grafana is up).

**Grafana** (#66, #68). Open `PUBLIC_ORIGIN/grafana/` (not `127.0.0.1`: the login form and Grafana Live check the Origin against it) and log in as `GRAFANA_ADMIN_USER` (default `admin`) with `GRAFANA_ADMIN_PASSWORD` from `.env`. Sign-up, anonymous access, public dashboards and external snapshots are off. After 5 failed logins for one user name, Grafana blocks that user for 5 minutes.

Everything is provisioned from `infra/grafana/`, copied into the image at build time:

| Path | What |
|---|---|
| `provisioning/datasources/prometheus.yml` | Datasource with the fixed uid `prometheus`, read-only in the UI |
| `provisioning/datasources/alertmanager.yml` | Datasource with the fixed uid `alertmanager` (#67): alerts and silences under Alerting |
| `provisioning/dashboards/juno.yml` | Loads every JSON file below into the folder **JUNO** |
| `dashboards/*.json` | `JUNO / Overview` (targets up, req/s, 5xx ratio, p95, TMDB, public API, Node.js processes), `JUNO / Realtime` (users online, sockets, events), `JUNO / Database` (PostgreSQL) |

Grafana has **no volume**: every new container starts from the repo. The admin password from `.env` therefore always applies (with a volume, only on the first start), and anything changed only in the UI disappears on the next `make`. Sessions end when the container is recreated: log in again.

**Changing a dashboard.** Saving in the UI is refused on purpose (`allowUiUpdates: false`): the repo is the source of truth.

1. Open the dashboard, edit the panels (Edit → do not save).
2. **Export → Export as JSON**, leave "Export for sharing externally" **off** (it would replace the datasource uid with a placeholder), and download the file.
3. Replace the file in `infra/grafana/dashboards/`. Keep its `uid`. In a new dashboard, set a readable `uid` (`juno-<name>`), the tag `juno` and the datasource uid `prometheus`.
4. `make`, check the result, open a PR. `make smoke` checks that every file in that folder is loaded.

Panels use `rate(...[$__rate_interval])`: Grafana derives that window from the datasource's `timeInterval` (15 s, equal to the scrape interval), so it always covers at least 4 scrapes. Counters only exist after their first increment: a panel shows "No data" until the feature it measures has been used once.

**Alerting** (#67). Prometheus evaluates the rules in `infra/prometheus/rules/alerts.yml` every 15 s and sends what fires to Alertmanager (`infra/alertmanager/alertmanager.yml`). Both files are baked into their images. The Prometheus build runs `promtool test rules` on `infra/prometheus/tests/alerts.test.yml` and the Alertmanager build runs `amtool check-config`, so a broken rule or config fails `make` and CI.

| Alert | Fires when | `for:` (demo / production) | Severity |
|---|---|---|---|
| `ServiceDown` | a scrape target answers nothing (`up == 0`) | 1m / 5m | critical |
| `PostgresDown` | the exporter cannot reach the database (`pg_up == 0`) | 1m / 5m | critical |
| `HighErrorRate` | more than 5% of the API requests answer 5xx over 2 min, with at least 0.05 req/s | 1m / 5m | warning |
| `HighLatency` | p95 of the API requests above 1 s over 5 min, with at least 0.05 req/s | 1m / 10m | warning |

`for:` is short so an alert can be fired live, and never under 1 minute, so one failed scrape does not fire anything. While `PostgresDown` fires, Alertmanager mutes `HighErrorRate` (the cause, not the symptom). There is **no external receiver** (Discord, Slack): the `backend` network has no internet, and the demo must work offline. To add one, see the comment in `alertmanager.yml` (secrets go through `*_file` fields, never in the file).

Alertmanager has **no volume**: silences are lost when the container is recreated. Nothing is published: alerts are seen in Grafana, behind its login.

- **Alerting → Alert rules**: the four rules, read from Prometheus (state: Normal, Pending, Firing).
- **Alerting → Alert list / Silences**, datasource **Alertmanager**: what Alertmanager received.

**Live demo** (about 1 to 1.5 minutes):

```bash
docker compose stop realtime     # in Grafana: ServiceDown pending, then firing
docker compose start realtime    # resolved at the next evaluation
docker compose stop postgres     # PostgresDown; the app answers 5xx meanwhile
docker compose start postgres
```

To run the rule tests by hand without rebuilding:

```bash
docker compose exec prometheus promtool test rules /etc/prometheus/tests/alerts.test.yml
docker compose exec nginx curl -s http://prometheus:9090/api/v1/alerts   # what is pending or firing
```

To change a rule: edit `rules/alerts.yml`, update or add a case in `tests/alerts.test.yml`, run `make`. A rule without a matching test change usually fails the build: that is the point.

**Database roles outside Prisma** (#64). Roles belong to the PostgreSQL cluster, not to the schema, so they are not Prisma migrations. They are not a `/docker-entrypoint-initdb.d` script either: that only runs on an empty volume, never on the volumes the team already has. `db-roles` runs `infra/postgres/roles.sql` on every `make`: it creates `juno_exporter` if it is missing and sets its password and attributes again each time. Changing `POSTGRES_EXPORTER_PASSWORD` in `.env` therefore takes effect on the next `make`, with no `make clean`.

**Migrations run on every `make` and `make dev`** (#74). `migrate` applies only the migrations that are pending (`prisma migrate deploy`): with nothing pending it does nothing. It never creates migrations and never resets the database: creating them is `migrate dev`, a development command for the schema owner (`docs/database/prisma_guide.md`). If a migration fails, `web` does not start and `make` stops with `service "migrate" didn't complete successfully`: see the logs with `make logs s=migrate`.

Every long-running service has `restart: unless-stopped` (`migrate` has `restart: "no"`: it runs once per `make`), so the stack comes back after a reboot if the Docker service is enabled (`systemctl is-enabled docker`).

---

## 4. Development mode

```bash
make dev
```

Same nginx, TLS and URL as evaluation mode, so cookies and `wss://` behave the same.
Each container bind-mounts only its own app and `packages/shared`. `web` runs `next dev` and `realtime` runs `tsx watch`.

- **What the containers see.** Not the whole checkout: `.env` (every secret) and `.git` (hooks run on your host) stay out of reach of dev dependencies. Root `package.json`, the lockfile and `node_modules` come from the image. CI checks this on every PR.
- **File ownership.** Dev containers run as `DEV_UID:DEV_GID` from `.env`. `make env` sets them: `0:0` with rootless Docker (container root maps to your user), otherwise your `id -u` / `id -g`. If you switch Docker mode later, delete both lines from `.env` and run `make env`.
- **Dependencies or root files changed?** Run `make dev` again. `node_modules` lives in anonymous volumes that are recreated from the new image, so host packages (another OS or CPU arch) never leak in.
- **Changes in `packages/shared`** are compiled when the containers start: restart with `make dev`.
- **Hot reload misses changes** (Docker Desktop on macOS/Windows): set `WATCHPACK_POLLING=true` in `.env`.
- `make smoke` refuses to run against the dev stack: run `make dev-down && make` first.

Outside Docker (faster for lint and type errors):

```bash
npm ci
npm run lint && npm run typecheck && npm run build
```

---

## 5. HTTPS and the self-signed certificate

On first start, nginx generates an ECDSA certificate for `localhost` / `127.0.0.1` (valid 365 days) into the `juno_certs` volume.
It is never committed and never baked into an image. `make clean` deletes it, and a new one is generated on the next start.
It is not renewed automatically: after 365 days, or to regenerate it without losing data, run `make down && docker volume rm juno_certs && make`.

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
- A generated secret that exists but is empty (for example, `.env` copied by hand from `.env.example`) is not refilled: `make env` stops with an error. Delete that line and run `make env` again.
- `INTERNAL_API_SECRET` is generated by `make env` and shared only by `web` and `realtime` for internal requests.
- `FT_CLIENT_ID` and `FT_CLIENT_SECRET` (Sign in with 42, #126) are optional and given only to `web`. Fill them in by hand from your own 42 app, with the callback `PUBLIC_ORIGIN` + `/api/auth/callback/intra42`. With them empty, the app starts and the 42 provider does not exist.
- `POSTGRES_EXPORTER_PASSWORD` is generated by `make env` and given only to `db-roles` (which sets it) and `postgres-exporter` (which uses it). On an existing `.env`, `make` appends it automatically.
- `STATUS_PAGE_PASSWORD` (status page login) and `POSTGRES_BACKUP_PASSWORD` (role `juno_backup`) are generated by `make env`. `BACKUP_UID`/`BACKUP_GID` are detected like `DEV_UID`/`DEV_GID`. `make env` also creates `./backups` (`700`) before Docker can create it as root.
- `GRAFANA_ADMIN_PASSWORD` and `GRAFANA_SECRET_KEY` are generated by `make env` and given only to `grafana`. Change the password in `.env` and run `make`: it applies on the next start (no volume). `GRAFANA_ADMIN_USER` defaults to `admin`.
- Values are read by both `make` and `docker compose`, and both expand `$`. The generated secrets are hex; avoid `$` in values you set by hand.
- Each container receives **only the variables it needs** (explicit `environment:` blocks in `docker-compose.yml`, no `env_file`). nginx never sees the database password.
- `DATABASE_URL` is built in `docker-compose.yml` from the `POSTGRES_*` values, with the service name `postgres` as host (not `localhost`).
- **Rule:** a new variable = a PR that updates `.env.example`, reviewed by the Tech Lead.
- **Never** put secrets in `NEXT_PUBLIC_*` variables: Next.js inlines them into the JavaScript sent to browsers, at build time.

---

## 7. Continuous integration (`.github/workflows/ci.yml`)

Runs on every pull request to `main` (and on pushes to `main`):

| Job | Checks |
|---|---|
| Lint, typecheck, build | `npm ci`, ESLint, TypeScript, `next build` + realtime build |
| Secret scan | gitleaks over the **whole Git history** |
| Docker stack | `make config`, `make` on a clean runner (the clean-clone test), `make smoke`, `make smoke-api`, then `make smoke-restore` (backup and restore drill) |
| Docker dev mode | `make dev`, web and Socket.io answer through nginx, and the dev containers cannot see `.env` or `.git` |

`make smoke` (`scripts/smoke/e2e.sh`) needs only `docker compose` and `curl`. It checks:

- the redirect to `PUBLIC_ORIGIN`, including with a forged `Host`;
- TLS 1.1 rejected (the client is forced to offer it: OpenSSL 3 clients refuse it by default, so a plain check would always pass);
- the certificate verified without `-k`;
- `migrate` exited 0 and **every migration folder in the repo is applied**, on the first start and again after the restart (a re-run with nothing pending must succeed);
- pages, health endpoints and database readiness;
- Prometheus: no published port, **every job in `prometheus.yml` up**, web's own metrics stored (not only `up`), and `pg_up 1` (the exporter really reached the database);
- Alerting: Alertmanager ready with no published port, **every rule in `infra/prometheus/rules/` loaded**, Prometheus sending to `alertmanager:9093`, and **nothing firing on a healthy stack** (no false positives);
- `db-roles` exited 0, `juno_exporter` is `pg_monitor` and **not** superuser, and the exporter has no published port;
- Grafana: no published port, login required (redirect to the login page, API answers 401 without credentials or with wrong ones), `/grafana/metrics` blocked, version hidden in `/api/health`, admin login with the `.env` credentials and a `Secure`, `HttpOnly`, `SameSite=Strict` session cookie, the `prometheus` datasource able to query Prometheus, the `alertmanager` datasource provisioned, **every JSON file in `infra/grafana/dashboards/` loaded**, and sign-up, anonymous access, public dashboards, external snapshots and Grafana's own metrics off (read back from Grafana's effective settings);
- `/api/metrics` and `/internal/*` blocked;
- a `wss://` handshake that reaches Socket.io (HTTP 101 plus the Engine.IO `open` packet), and a foreign Origin rejected;
- no published Postgres port and no internet from the internal network;
- status page: 401 without or with wrong credentials, 200 with the `.env` ones, no service down, the last backup shown, no error details;
- backups: `backup` healthy with no published port, a complete backup whose checksums match, `700`/`600` and owned by you, only one version kept, ignored by Git, `web` sees only the status file, `juno_backup` is `pg_read_all_data`, not superuser, and cannot write;
- **data persisting across `docker compose down` / `up`**.

CI runs on rootful Docker, so it does not cover rootless: run `make smoke` on a cluster machine before a release.
The `main` ruleset does not require these checks yet (to be decided in ADR-0007).

---

## 8. Integration points for each owner

| Owner | Where | What to know |
|---|---|---|
| Bruna (frontend) | `apps/web/src/` | Bare scaffold: Next.js 16 App Router, Tailwind v4, no fonts yet. `next/font/google` (D-7) downloads fonts at **build time**, so the Docker build then needs internet. |
| Gabriela (Prisma) | `apps/web/prisma/` | `prisma generate` runs in the `build` script of `@juno/web`. Migrations merged to `main` are applied by the `migrate` service on the next `make` / `make dev` (#74): nobody runs `migrate deploy` by hand. The `migrate` image copies `prisma.config.ts` and `prisma/` only: if the config ever imports another file, add it to the `migrate` stage of `apps/web/Dockerfile`. |
| Edgar (realtime) | `apps/realtime/src/` | Socket.io is served at `/socket.io/` on the **same origin** as the web app (no CORS, no extra port). The client connects with `io({ path: "/socket.io/" })`, with no hard-coded host. The Origin check in `allowRequest` must stay. |
| Tiago (auth, API) | `web` environment | `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (= `PUBLIC_ORIGIN`) are already wired. nginx forwards `Host` with the port and `X-Forwarded-Proto: https`, which Server Actions and secure cookies need. The upload limit is 5 MB (`client_max_body_size`); tell me if avatars need a different limit. |
| Everyone | `packages/shared/` | Cross-service contracts (event names, payload types). Dependency-free until the validation library is chosen (#36). |

---

## 9. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `bind: address already in use` | Another process uses 8443/8080. Change `HTTPS_PORT`/`HTTP_PORT` **and** `PUBLIC_ORIGIN` in `.env`. |
| `permission denied ... port 443` | Rootless Docker with `HTTPS_PORT=443`. Use 8443, or lower `net.ipv4.ip_unprivileged_port_start` (needs root). |
| `required variable ... run make env` | `.env` is missing or incomplete. Run `make env`. |
| `gen-env: error: ... is empty in .env` | A secret line exists without a value. Delete that line and run `make env`. |
| `e2e: the dev stack is running` | `make smoke` only tests evaluation mode: `make dev-down && make`, then `make smoke`. |
| `backup` is unhealthy / `make` fails on it | `make logs s=backup`. Section 6 of [backup-restore.md](backup-restore.md). |
| `/status` keeps asking for the login | User `admin` (or `STATUS_PAGE_USER`), password: `grep STATUS_PAGE_PASSWORD .env`. |
| Socket connects then drops / `websocket error` | `PUBLIC_ORIGIN` does not match the URL in the browser bar (the port counts). |
| "Invalid Server Actions request" | Same cause: the origin seen by Next.js differs from the browser's. |
| `/api/health/ready` returns 503 | Database not reachable or wrong credentials: `make logs s=web` shows the reason. If you changed `POSTGRES_PASSWORD` after the first start, Postgres still has the old one: `make clean` (deletes data) or change it with `ALTER USER`. |
| `/health/ready` returns 503 for realtime | `web` is unavailable or not ready. Check `make logs s=realtime` and `make logs s=web`. |
| `service "migrate" didn't complete successfully` | A migration failed, so `web` was not started. `make logs s=migrate` shows the SQL error. Common causes: a migration file edited after it was applied (restore it and create a new migration), or a migration that conflicts with existing data. |
| `migrate` shows `Exited (0)` in `make ps` | Normal: it is a one-shot service. It runs again on the next `make`. |
| `Can't write to .../@prisma/engines` in `make logs s=migrate` | The image has no schema engine for this platform. The build guard in the `migrate` stage should prevent it: rebuild with `docker compose build --no-cache migrate` and report it. |
| An alert fires on a healthy stack (`make smoke`: "no alert firing" fails) | See which one: `docker compose exec nginx curl -s http://prometheus:9090/api/v1/alerts`. `ServiceDown` names the `job` that is down (`make ps`, `make logs s=<service>`) |
| `/grafana/` returns 502 | Grafana is starting or down: `make ps`, `make logs s=grafana`. The app keeps working meanwhile. |
| Grafana login fails with the password from `.env` | `.env` changed after the container started: run `make` (Grafana has no volume, so the new password applies). After 5 failures the user is blocked for 5 minutes. |
| Grafana: "origin not allowed" or Live (WebSocket) errors | Grafana opened at another origin than `PUBLIC_ORIGIN` (for example `127.0.0.1`). |
| "Cannot save provisioned dashboard" | Expected: export the JSON and commit it (section 3, Grafana). |
| A Grafana panel shows "No data" | The metric has no series yet (counters appear after their first increment), or the target is down: check `JUNO / Overview` → Scrape targets. |
| `make` fails at `promtool check config` | `infra/prometheus/prometheus.yml` is invalid. The build log shows the line. |
| `prometheus` is `unhealthy` | `make logs s=prometheus`. One common cause is a full disk: the retention limits keep the volume under 512 MB, but the host's `/var` (or Docker's data root) must have that much free. |
| `service "db-roles" didn't complete successfully` | `make logs s=db-roles`. `POSTGRES_EXPORTER_PASSWORD is empty or unset` means `.env` lacks it: run `make env`. `permission denied` on `/roles.sql` means the file is not readable by others in your checkout (`chmod 644 infra/postgres/roles.sql`). |
| `pg_up` is 0 / exporter logs `password authentication failed` | The exporter's password differs from the role's. Run `make` again: `db-roles` sets the role's password from `.env` on every start. |
| A target is down in Prometheus | Query `/api/v1/targets` (section 3): `lastError` gives the reason. `404` from web means the request carried `X-Real-IP`; a timeout means the service is down or not on `backend`. |
| 429 `Try again in a minute.` on register, messages or friend requests | nginx's rate limit (section 3), common after manual tests. Wait a minute, or `docker compose restart nginx` to empty the counters. `make logs s=nginx` shows `rl=REJECTED` |
| CSS/JS 404 in production mode | Static assets missing from the image: check the `COPY` of `.next/static` and `public` in `apps/web/Dockerfile`. |
| `EACCES` in `make dev` | `DEV_UID`/`DEV_GID` do not match your Docker mode (for example, `.env` created before switching between rootless and rootful). Delete both lines from `.env`, run `make env`, then `make dev`. |

---

## 10. Security notes

- Only nginx publishes ports, bound to `127.0.0.1` by default (`BIND_ADDRESS`). Set `0.0.0.0` only for tests from other machines: it exposes the app to your network.
- Prometheus's UI and API have **no authentication**: anyone who reaches port 9090 can read every metric. That is why it is only on `backend` and publishes no port. Its only human-facing access is Grafana, behind nginx and a login.
- Grafana: login required (sign-up and anonymous access off), session cookie `Secure` + `HttpOnly` + `SameSite=Strict`, version hidden from anonymous visitors, public dashboards and external snapshots off (both would publish data without a login), Grafana's own `/metrics` off and also blocked at nginx. It is only on `backend`, so it cannot reach the internet: no plugin downloads, no telemetry. `GRAFANA_SECRET_KEY` replaces Grafana's built-in default key, which is public.
- postgres-exporter connects as `juno_exporter`, never as the owner user: `pg_monitor` reads the statistics views but no application table, and cannot write (checked by the smoke test). `CONNECTION LIMIT 3` keeps it from using up the database's connections. `sslmode=disable` is acceptable only because the connection never leaves the internal network.
- `web` and `realtime` run as the unprivileged `node` user with all Linux capabilities dropped and `no-new-privileges`. Application files in the images are owned by root (read-only for the app).
- `nginx` and `postgres` have `no-new-privileges` but keep their default capabilities: their entrypoints need `CHOWN`, `SETUID` and `SETGID` to drop privileges. Dropping the rest with an explicit `cap_add` is a follow-up that needs testing.
- In dev mode, containers mount only their own source: `.env` and `.git` stay on the host (section 4).
- nginx overwrites `X-Forwarded-For` (it is the first hop), so clients cannot spoof their IP to the apps. nginx itself sees one address for every client (Docker's port proxy, or the rootless port driver), so its per-IP rate limit is one limit for everybody (section 3, Rate limits).
- Rate limits (#196): known gaps. Login has no per-IP limit, so one password tried against many emails (password spraying) is only limited per email by the app. One person can fill the register bucket and block sign-ups for everybody for about a minute. Both are accepted for a deployment bound to `127.0.0.1`.
<<<<<<< HEAD
- Install scripts (#159): a dependency can run any code during `npm ci`, as root in the build and as you on your machine. `allowScripts` in the root `package.json` lists the packages that may: `@prisma/engines` (downloads the schema engine), `prisma` (checks the Node.js version) and `esbuild` (checks its native binary), each pinned to the reviewed version. `@scarf/scarf` (install analytics, pulled in by `swagger-ui-dist`) is denied. With npm 11.16 or later, `npm ci` names any package that is not reviewed yet: check it with `npm install-scripts ls`, read what its script does, then `npm install-scripts approve <pkg>` or `deny <pkg>`. A version bump of an approved package needs a new approval: that is the point. npm 12 blocks unreviewed scripts by default.
- Telemetry (#159): `CHECKPOINT_DISABLE=1` (Prisma CLI) and `NEXT_TELEMETRY_DISABLED=1` are set in every build stage of the web image and in CI. Prisma Studio (`make studio`, dev only) has no login: it is reachable only on `127.0.0.1` and only while the command runs.
=======
- Backups hold password hashes, API key hashes and sessions: `./backups` is `700`/`600`, owned by you, ignored by Git and by the Docker build context. The backup service reads the database as `juno_backup` (cannot write); only `make restore` uses the owner's password. `web` mounts only `./backups/.status`.
- The status page has its own login (Basic, over HTTPS only), compared in constant time, and shows up / down only. There is no rate limit on it in `web`; the password is 64 random hex characters.
>>>>>>> origin/main
- Secrets never enter images: `.dockerignore` excludes `.env` files at any depth (`**/.env`, `**/.env.*`) and certificates, and secrets are passed only at runtime.
- Secrets committed to Git cannot be truly removed from history. If one leaks, **rotate it** first, then clean up.
