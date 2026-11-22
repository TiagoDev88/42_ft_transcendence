
# 0002. Runtime, tooling and base images

- **Status:** Proposed
- **Date:** 2026-11-22
- **Owner:** Gabriel
- **Related:** #56, #57

## Context

Every member and the evaluator must build the same images and get the same behaviour. The evaluation runs on a Debian machine. A previous version of this project lost time to Alpine/BusyBox differences: a healthcheck using GNU `wget` flags failed silently and blocked the whole `depends_on` chain.

## Decision

| Component | Choice |
|---|---|
| Language | TypeScript in `web`, `realtime` and `shared` |
| Node.js | 26, pinned in `.nvmrc` and in the image tag |
| `web` and `realtime` images | `node:26-trixie-slim` (Debian 13), multi-stage, `runner` target |
| Database | `postgres:18-trixie` |
| Edge | `nginx:1.30-trixie`, plus the `openssl` CLI for certificate generation |
| Orchestration | Docker Compose v2 plugin (`docker compose`, with a space) |
| Entry point | GNU `make` (`make`, `make dev`, `make clean`…) |

- Images are pinned to a **major (or minor) tag**, not to a digest.
- Images are based on **Debian, not Alpine**.
- `package.json` `engines` and `.nvmrc` must name the same Node.js major version.

## Alternatives considered

- **Alpine images:** rejected. They are smaller, but musl and BusyBox differ from the Debian evaluation machine (tool flags, DNS behaviour, native modules such as Prisma engines). Saving image size is not worth debugging differences that only show up on one machine.
- **Pinning by digest:** rejected for now. It gives fully reproducible builds but blocks base-image security updates until someone bumps the digest by hand. Major/minor tags receive patch and security updates automatically.
- **PostgreSQL 19:** rejected for now. 19.0 is brand new; we take 18, which already has several minor releases with fixes.
- **Node.js 24:** possible, but 26 is the current Active LTS line, so it stays supported for the whole project.

## Consequences

- Slim images have no `curl` or `wget`: healthchecks use Node's built-in `fetch` (`node -e "fetch(...)"`).
- Images are larger than Alpine ones. This is accepted.
- Postgres 18 images keep data under `/var/lib/postgresql/<major>/docker`: the volume is mounted at `/var/lib/postgresql`, not at `.../data`.
- Rebuilding at different times can pull different patch versions. CI builds from scratch on every PR, so a breaking patch shows up early.
- **To fix before Accepted:** the root `package.json` says `"node": ">=24"` while `.nvmrc` says `26`. Align them on 26.
