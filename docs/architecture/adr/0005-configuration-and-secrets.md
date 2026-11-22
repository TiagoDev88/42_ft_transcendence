
# 0005. Configuration and secrets

- **Status:** Proposed
- **Date:** 2026-11-22
- **Owner:** Gabriel
- **Related:** #56, #22

## Context

The subject requires credentials (API keys, environment variables) in a local `.env` file ignored by Git, plus an `.env.example`. A secret committed to Git cannot be truly removed from history: prevention is the only reliable protection. The project needs a database password, an auth signing secret and a TMDB token.

## Decision

- **One `.env` at the repository root**, git-ignored, created with mode `600`.
- **`make env`** creates it from `.env.example`:
  - generates the secrets (64 hex characters from `/dev/urandom`);
  - **never overwrites** an existing `.env`;
  - appends only the keys that `.env.example` gained since.
- **Least privilege per container:** each service receives only its own variables, through explicit `environment:` blocks in `docker-compose.yml`. No `env_file:`. nginx never sees the database password.
- `DATABASE_URL` is built in `docker-compose.yml` from the `POSTGRES_*` values, with the service name `postgres` as host.
- **No secret in a `NEXT_PUBLIC_*` variable.** Next.js inlines those into the JavaScript sent to browsers.
- **No secret in an image:** `.dockerignore` excludes `.env` and certificates; secrets are passed only at runtime.
- **A new variable is a PR that updates `.env.example`**, with a comment and an owner. `CODEOWNERS` requests the Tech Lead's review.
- **Gitleaks** scans the whole Git history in CI.

## Alternatives considered

- **Docker Compose `secrets:` (files mounted in `/run/secrets`):** more secure, because secrets do not appear in `docker inspect` or the process environment. Rejected for now: every library (Prisma, Better Auth, Next.js) would need to read files instead of environment variables, which adds work for every member. It can be revisited later for the database password.
- **HashiCorp Vault:** that is part of a Cybersecurity module (WAF + Vault) we did not choose. It would be too much infrastructure for the value it adds here.
- **Committing a development `.env`:** rejected. Shared secrets in Git are leaked secrets.

## Consequences

- One command gives every member a working, unique set of secrets.
- Environment variables are visible to anyone with access to the Docker daemon (`docker inspect`). This is accepted on a local machine, where Docker access already means full control of the containers.
- Postgres applies `POSTGRES_PASSWORD` **only on the first start** with an empty volume. Changing it in `.env` later has no effect: run `make clean` (deletes data) or `ALTER USER`.
- `TMDB_READ_ACCESS_TOKEN` cannot be generated; each member fills it in by hand.
- If a secret leaks: **rotate it first**, then clean up.