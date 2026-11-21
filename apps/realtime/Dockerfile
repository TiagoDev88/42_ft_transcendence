# syntax=docker/dockerfile:1
# JUNO realtime (Express + Socket.io).
# Build context: the repo root (one lockfile for all npm workspaces):
#   docker build -f apps/realtime/Dockerfile .
#
# Targets:
#   dev     - all dependencies, source bind-mounted, tsx watch
#   runner  - production image (default): compiled JS, prod deps only, non-root

ARG NODE_IMAGE=node:26-trixie-slim

FROM ${NODE_IMAGE} AS base
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/realtime/package.json apps/realtime/
COPY packages/shared/package.json packages/shared/

# --- deps: every dependency (build tools included).
FROM base AS deps
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# --- dev: used with bind mounts; the source is not copied.
FROM deps AS dev
ENV NODE_ENV=development
# Anonymous volumes (node_modules, .next) are initialised from these paths:
# create them owned by the UID the dev container runs as (docker-compose.dev.yml),
# otherwise Docker creates them as root and the app cannot write to them.
ARG DEV_UID=1000
ARG DEV_GID=1000
RUN mkdir -p apps/realtime/node_modules packages/shared/node_modules \
    && chown -R "${DEV_UID}:${DEV_GID}" /repo
USER ${DEV_UID}:${DEV_GID}
EXPOSE 4000
# Shared contracts are compiled once at start, then tsx watches realtime.
CMD ["sh", "-c", "npm run build -w @juno/shared && npm run dev -w @juno/realtime"]

# --- build: compile TypeScript.
FROM deps AS build
COPY packages/shared packages/shared
COPY apps/realtime apps/realtime
RUN npm run build -w @juno/shared && npm run build -w @juno/realtime

# --- prod-deps: runtime dependencies of realtime (and its workspace links) only.
FROM base AS prod-deps
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --workspace @juno/realtime --no-audit --no-fund

# --- runner
FROM ${NODE_IMAGE} AS runner
ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app
COPY --from=prod-deps /repo/node_modules ./node_modules
COPY --from=build /repo/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /repo/packages/shared/dist ./packages/shared/dist
COPY --from=build /repo/apps/realtime/package.json ./apps/realtime/package.json
COPY --from=build /repo/apps/realtime/dist ./apps/realtime/dist

USER node
EXPOSE 4000
CMD ["node", "apps/realtime/dist/server.js"]
