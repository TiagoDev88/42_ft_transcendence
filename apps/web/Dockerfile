# syntax=docker/dockerfile:1
# JUNO web (Next.js frontend + backend).
# Build context: the repo root (one lockfile for all npm workspaces):
#   docker build -f apps/web/Dockerfile .
#
# Targets:
#   dev     - all dependencies, source bind-mounted by docker-compose.dev.yml
#   migrate - one-shot `prisma migrate deploy`, run before web starts (#74)
#   runner  - production image (default): standalone server, non-root

ARG NODE_IMAGE=node:26-trixie-slim

FROM ${NODE_IMAGE} AS base
# No telemetry or update checks from the Next.js and Prisma CLIs (#159).
# Every stage built on `base` inherits them: deps, migrate, dev, build, and
# the `seed` service, which runs the `build` stage with internet access.
# The runner starts from NODE_IMAGE again, but it has neither CLI.
ENV NEXT_TELEMETRY_DISABLED=1 \
    CHECKPOINT_DISABLE=1
WORKDIR /repo

# --- deps: install from the lockfile only. This layer is cached until a
# package.json or package-lock.json changes, not on every source edit.
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/realtime/package.json apps/realtime/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# --- migrate: applies the pending migrations, then exits (#74).
# The runner has no Prisma CLI (standalone output, no devDependencies), so
# migrations get their own target. It needs only the CLI (from deps), the
# config and prisma/ (schema + migrations): no app source, no Next.js build.
FROM deps AS migrate
ENV NODE_ENV=production
WORKDIR /repo/apps/web
COPY apps/web/prisma.config.ts ./
COPY apps/web/prisma ./prisma
# Build-time guard. `migrate deploy` runs a native schema engine that npm ci's
# postinstall downloads for the detected platform. At runtime the container
# has no internet (backend network) and runs as `node`, which cannot write to
# node_modules: a missing engine would fail there with "Can't write to
# .../@prisma/engines". `prisma --version` fetches it now if needed, and
# fails the build (exit 1) if it cannot.
RUN /repo/node_modules/.bin/prisma --version
USER node
CMD ["/repo/node_modules/.bin/prisma", "migrate", "deploy"]

# --- dev: used with bind mounts; the source is not copied.
FROM deps AS dev
ENV NODE_ENV=development
# Anonymous volumes (node_modules, .next) are initialised from these paths:
# create them owned by the UID the dev container runs as (docker-compose.dev.yml),
# otherwise Docker creates them as root and the app cannot write to them.
ARG DEV_UID=1000
ARG DEV_GID=1000
# /app/uploads/avatars: the dev avatars volume (#42), same rule as above.
RUN mkdir -p apps/web/.next apps/web/node_modules packages/shared/node_modules /app/uploads/avatars \
    && chown -R "${DEV_UID}:${DEV_GID}" /repo /app/uploads/avatars
USER ${DEV_UID}:${DEV_GID}
EXPOSE 3000
CMD ["sh", "-c", "npm run build -w @juno/shared && npm run dev -w @juno/web -- --hostname 0.0.0.0"]

# --- build
FROM deps AS build
COPY packages/shared packages/shared
COPY apps/web apps/web
# Prisma (#12): the `build` script of @juno/web runs `prisma generate` before `next build`.
RUN npm run build -w @juno/shared && npm run build -w @juno/web

# --- runner: only the traced standalone output, no dev dependencies.
FROM ${NODE_IMAGE} AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app

# Files stay owned by root (the app cannot modify its own code); only the
# Next.js cache directory is writable by the runtime user.
COPY --from=build /repo/apps/web/.next/standalone ./
# standalone does not include static assets: copy them or every CSS/JS file 404s.
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /repo/apps/web/public ./apps/web/public
# Avatars (#42): the named volume is created from this folder, so it must
# already exist owned by node, or the volume starts owned by root and uploads fail.
RUN mkdir -p apps/web/.next/cache /app/uploads/avatars \
    && chown node:node apps/web/.next/cache /app/uploads/avatars

USER node
EXPOSE 3000
# Healthcheck lives in docker-compose.yml (uses node's fetch: no curl needed).
CMD ["node", "apps/web/server.js"]
