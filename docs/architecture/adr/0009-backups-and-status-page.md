# 0009. Backups, restore and status page

- **Status:** Proposed
- **Date:** 2026-12-13
- **Owner:** Gabriel
- **Related:** #61, ADR-0004, ADR-0005, ADR-0006, ADR-0008

## Context

The bonus module *Health check and status page with automated backups and disaster recovery procedures* (#61, Minor) needs four things on top of the health endpoints and healthchecks that already exist (ADR-0008):

- automatic backups of the database and of the avatars volume, with a retention policy;
- a restore procedure, written and tested from a clean clone;
- a status page that shows each service as up or down;
- no backup file in Git, and restricted permissions on them.

Constraints: the stack runs on rootful Docker (Debian VM, evaluation) and rootless Docker (42 clusters, ADR-0006); `make clean` deletes every named volume; the dumps hold password hashes, API key hashes and sessions.

## Decision

### Backups

- A long-running `backup` service (image `postgres:18-trixie`, the same as the server, so `pg_dump` is never older): one backup at start, then every `BACKUP_INTERVAL_MINUTES` (360). A shell loop with `sleep`, not cron: cron needs root and a daemon.
- **Destination: `./backups` on the host (bind mount), not a named volume.** `make clean` deletes the named volumes; a backup in one would die with the database it protects. `make fclean` deletes `./backups` explicitly.
- **Owner: the person who ran `make`.** The service runs as `BACKUP_UID:BACKUP_GID`, detected by `make env` like `DEV_UID` (own uid with rootful Docker, `0` with rootless, which is the user on the host). Folders `700`, files `600` (`umask 077`). `make env` creates the folder before Docker does, or Docker would create it as root.
- **Read-only database role `juno_backup`** (`pg_read_all_data`, created by `db-roles`): the backup service never has the owner's password.
- **Format:** one folder per run with `db.dump` (`pg_dump -Fc --no-owner --no-privileges`), `avatars.tar.gz`, `USERS` (number of accounts) and `SHA256SUMS`. Written as `.tmp-*` and renamed when complete, so a half backup never looks valid.
- **One version** (team decision, 13 Dec 2026): each new backup deletes the previous one, but only **after** it is complete and in place; a failed run leaves the old one untouched. The restore's safety copy (`-pre-restore`) is also one version, kept apart.
- **Empty-database guard:** with one version, the backup taken at start after a disaster (`make clean` or a lost volume, then `make`) would replace the only good copy with an empty database. So a database with **no accounts** never replaces a backup that has some: the run is skipped, logged, and the container stays healthy so `make restore` can run. The status page keeps showing the age of the kept backup.
- **Health:** a healthcheck reads a status file (last attempt ok, last success younger than two intervals + 15 min). No database connection, so it is free.

### Restore

- `make restore [b=<folder>]` (`scripts/restore.sh`): verify checksums, confirm, safety backup (`<ts>-pre-restore`), stop the writers, restore, start again.
- **Database in one transaction:** `DROP SCHEMA public CASCADE` + the converted dump, through `psql --single-transaction` with `ON_ERROR_STOP`. Any error rolls everything back. The dump is converted to SQL in full before `psql` starts: piping `pg_restore` into `psql` would commit a half restore if `pg_restore` died mid-way.
- **The host streams the files to one-shot containers on stdin** (`restore-db` as the owner, `restore-avatars` as uid 1000 with no network). No container except `backup` mounts `./backups`, and no password goes on a command line.

### Status page

- `/status` (page) and `/api/status` (JSON) in `web`. Checks run from `web` over the `backend` network: each service's liveness endpoint (2 s timeout), the database with `SELECT 1`, TMDB through its client, the backups from the status file. nginx is checked on port 80, where any answer is a 301.
- **Login: HTTP Basic with `STATUS_PAGE_USER` / `STATUS_PAGE_PASSWORD` from `.env`,** checked in `proxy.ts` (the page) and in the route handler (the API), with constant-time comparison. Separate from user accounts: the page is for whoever runs the stack, and the app has no admin role.
- **Up / down only.** No versions, hostnames, IPs or errors in the response; reasons go to the logs.
- **15 s cache** of the whole report (the promise, so concurrent requests share one run). Refreshing in a loop cannot load the database or spend the TMDB quota.
- `web` mounts only `./backups/.status` (read-only, timestamps): it never sees the dumps.

## Alternatives considered

- **Several versions (`BACKUP_KEEP`, e.g. 28 = 7 days):** recovers from a mistake noticed late, at the cost of disk and of keeping personal data longer. Rejected by the team: one version is enough for this project; the guard covers the main disaster case.
- **Named volume for the backups:** simpler permissions, but deleted by `make clean` (`down --volumes`). An `external` volume survives it, but it lives inside Docker's data root: the user cannot read or copy the files without `sudo`, and with rootless Docker not even with it. Rejected.
- **Backups with the owner's credentials:** one secret fewer, but a compromised backup container could change or delete the data. Rejected.
- **`pg_restore --clean --single-transaction`:** drops only the objects that are in the dump; tables added by a later migration would survive and break the next `migrate`. Rejected for the schema drop.
- **Status page in Grafana:** already behind a login and already shows `up`, but the issue asks for a page inside the app, and Grafana cannot see the backups or TMDB. Rejected.
- **Status page behind the user session:** every registered user would see the infrastructure state. Rejected.
- **Basic auth in nginx (`auth_basic`):** needs an htpasswd file generated at start and touches the nginx config that #196 also changes. Doing it in `web` keeps it in one place, testable, and the same in `make dev`. Revisit if a non-Next service needs the same login.
- **Off-site copies (S3, another host):** the real answer to a lost disk, but it needs an account and credentials the evaluation machine does not have. Documented as a manual copy instead.

## Consequences

- `make` now waits for the first backup (seconds on a small database). If backups cannot run, `make` fails: a backup that fails silently is worse.
- Data lost in a disaster: at most one interval (6 h by default).
- **A mistake noticed after the next backup cannot be undone:** the bad state is now the only copy. A deleted account or list must be restored within one interval.
- The guard reads the `user` table (Prisma `@@map("user")`): renaming it means updating `infra/backup/backup.sh`.
- Disk: one copy of the database and the avatars, plus one safety copy after a restore.
- A restore on another machine with a new `.env` logs every user out (`BETTER_AUTH_SECRET` signs the sessions).
- `pg_read_all_data` needs PostgreSQL 14+ (we run 18).
- New variables in `.env.example`: `STATUS_PAGE_USER`, `STATUS_PAGE_PASSWORD`, `POSTGRES_BACKUP_PASSWORD`, `BACKUP_INTERVAL_MINUTES`, `BACKUP_UID`, `BACKUP_GID`. `make env` appends them to existing `.env` files.
