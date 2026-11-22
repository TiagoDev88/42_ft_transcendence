
# 0001. Monorepo layout with npm workspaces

- **Status:** Proposed
- **Date:** 2026-11-22
- **Owner:** Gabriel
- **Reviewer:** Bruna
- **Related:** #56, #57

## Context

JUNO has two deployable Node.js services (`web` and `realtime`) that must agree on shared contracts, such as Socket.io event names and payload types. Five people work on it in parallel. The subject evaluates a single Git repository, and every member's commits must be visible in it.

Without an agreed layout, each member creates their own folders and tooling, and the services drift apart.

## Decision

One repository with **npm workspaces**:

```text
apps/web/          @juno/web       Next.js (frontend + backend); Prisma in apps/web/prisma/
apps/realtime/     @juno/realtime  Express + Socket.io service
packages/shared/   @juno/shared    cross-service contracts (types, event names)
infra/             edge and infrastructure config (nginx)
scripts/           helper scripts (env generation, smoke tests)
docs/              planning, architecture, guides
```

- A single `package-lock.json` at the root. `npm ci` at the root installs every workspace.
- `packages/shared` has **no runtime dependencies** until the validation library is chosen (#36). Apps import it as `@juno/shared`.
- Build order is fixed in the root `package.json`: `shared` first, then `realtime` and `web`.
- `.github/CODEOWNERS` maps each folder to its owner, so pull requests request the right reviewer automatically.

## Alternatives considered

- **One repository per service:** rejected. The subject evaluates one repository, and shared contracts would have to be copied or published between repositories.
- **pnpm, Turborepo or Nx:** rejected for now. They add caching and task graphs that pay off at a larger scale. They are also one more tool every member would have to learn and explain at evaluation. npm workspaces come with Node.js.
- **Everything inside the Next.js app:** rejected. The real-time service is a separate process with its own lifecycle (#16).

## Consequences

- One install command, one lockfile, and shared types checked by the compiler in both services.
- Two pull requests that add dependencies conflict on `package-lock.json`. Fix: rebase, then run `npm install` to regenerate it. Never resolve lockfile conflicts by hand.
- The Docker build context is the repository root, so `.dockerignore` must exclude `.env`, certificates and `node_modules`.
- A change in `packages/shared` can break both services: it needs a reviewer from each side.