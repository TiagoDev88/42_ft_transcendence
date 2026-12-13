
# 0006. Run modes and evaluation environment

- **Status:** Proposed
- **Date:** 2026-11-22
- **Owner:** Gabriel
- **Related:** #56, #20

## Context

The subject requires deployment with containers and a **single command**. The project must work in two kinds of environments:

- **42 cluster machines** run Docker in **rootless** mode (checked on 22 Nov 2026). Rootless Docker cannot publish ports below 1024, and container root maps to the user.
- **A Debian VM with rootful Docker**: the expected evaluation environment, and the only way to get complete host and container metrics for monitoring (#18).

Developers also need fast feedback (hot reload), which a production build does not give.

## Decision

**Two run modes, one origin:**

| Command | Mode | What runs |
|---|---|---|
| `make` (= `make up`) | Evaluation | Production builds; returns only when every service is healthy |
| `make dev` | Development | Source bind-mounted, `next dev` and `tsx watch` |

Both modes use the same nginx, TLS setup and URL, so cookies and `wss://` behave the same.

**Defaults work in rootless Docker.** Rootful setups change only `.env`:

| Variable | Rootless (default) | Rootful VM |
|---|---|---|
| `HTTPS_PORT` / `HTTP_PORT` | `8443` / `8080` | `443` / `80` allowed |
| `PUBLIC_ORIGIN` | `https://localhost:8443` | must match the URL used in the browser |
| `BIND_ADDRESS` | `127.0.0.1` | `127.0.0.1` with the browser inside the VM; `0.0.0.0` with the browser on the host through VirtualBox NAT |
| `DEV_UID` / `DEV_GID` (dev mode) | `0` / `0` | `id -u` / `id -g` |

**Definition of "one command":** on a clean clone, `make` brings the whole stack up healthy with no manual step. CI runs exactly this on a clean runner, followed by `make smoke`.

**Safety:** every `make` target is scoped to the Compose project `juno`. `make clean` deletes only this project's volumes; no target runs `docker system prune`.

## Alternatives considered

- **Requiring rootful Docker:** rejected. Members could not run the project on the cluster machines.
- **Requiring sudo for the sysctl `net.ipv4.ip_unprivileged_port_start`:** rejected. It is not available on the clusters.
- **A single mode for everything:** rejected. Without hot reload, every change waits for a production build. Without a production mode, the evaluation would run development builds.

## Consequences

- The project runs on cluster machines and in a VM with only `.env` changes.
- With VirtualBox NAT, port forwarding delivers traffic to the VM's network interface, not to its loopback. `BIND_ADDRESS=127.0.0.1` inside the VM makes the app unreachable from the host browser. With NAT, `0.0.0.0` exposes only the forwarded port; a **bridged** VM with `0.0.0.0` exposes the app to the whole network.
- A non-standard port is part of the origin: changing `HTTPS_PORT` requires changing `PUBLIC_ORIGIN` (and, later, the OAuth callback URLs).
- The **first build needs internet**. The evaluation machine must reach the hosts below, or the images must be built before the evaluation (#159):

  | Host | Why | When |
  |---|---|---|
  | `registry-1.docker.io`, `auth.docker.io`, `production.cloudflare.docker.com` | Base images: `node`, `postgres`, `nginx`, `prom/prometheus`, `prom/alertmanager`, `grafana/grafana` | Build and pull |
  | `quay.io` and its CDN | `postgres-exporter` image | Pull |
  | `registry.npmjs.org` | `npm ci` | Build |
  | `binaries.prisma.sh` | Prisma schema engine: postinstall of `@prisma/engines`, and the `prisma --version` guard of the `migrate` stage | Build |
  | `deb.debian.org` | `apt-get install openssl` in the nginx image | Build |
  | `fonts.googleapis.com`, `fonts.gstatic.com` | `next/font/google` downloads the fonts during `next build`; the browser never calls Google | Build |
  | `api.themoviedb.org` | Catalog data, from `web` and the `seed` one-shot | Runtime |

  Not contacted, on purpose: `checkpoint.prisma.io` and `telemetry.nextjs.org` (`CHECKPOINT_DISABLE`, `NEXT_TELEMETRY_DISABLED` in the images and in CI), and the `@scarf/scarf` install script (denied in `allowScripts`).
  Docker Hub limits anonymous pulls per IP: a shared network (a campus, CI) can hit the limit, and the build then fails with `toomanyrequests`.
  To check this list, watch DNS during a build that downloads everything: `sudo tcpdump -ni any port 53` while `docker compose build --no-cache --pull` runs (`--pull` downloads the base images again). The npm cache mount (`/root/.npm`) still hides npm traffic on later builds.
- In rootless mode, some host and container metrics are incomplete (cAdvisor). This is documented as a known limitation in #64.

## Open question

Where does the evaluation physically run: a cluster machine (rootless) or a VM? The decision above supports both, but the team should confirm it with the staff and record the answer here before the status changes to `Accepted`.