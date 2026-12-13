# Backups, restore and disaster recovery

How JUNO backs up its data, how to restore it, and what to do when things go wrong.
Owner: Gabriel (Tech Lead / DevOps). Card: #61. Decisions: [ADR-0009](../architecture/adr/0009-backups-and-status-page.md).

> **Closing condition of #61:** a teammate who did not build this restores the data end to end by following **only this page** (section 4).

---

## 1. What is backed up, where, and how often

| What | How | File |
|---|---|---|
| The database (accounts, lists, ratings, friends, messages, API keys, sessions, migration history) | `pg_dump --format=custom`, as the read-only role `juno_backup` | `db.dump` |
| Uploaded avatars (volume `juno_avatars`) | `tar` + gzip | `avatars.tar.gz` |
| Number of accounts in the dump | `SELECT count(*)` | `USERS` |
| Checksums of the dump and the archive | `sha256sum` | `SHA256SUMS` |

- **Where:** `./backups/<UTC timestamp>/` in your checkout, for example `backups/20261213T120000Z/`. It is a folder on your machine, not a Docker volume, so it survives `make clean` (which deletes the database volume).
- **When:** once when the stack starts, then every `BACKUP_INTERVAL_MINUTES` (default 360 = 6 h).
- **How many: one.** Each new backup deletes the previous one, but only once the new one is complete. A failed backup never deletes anything.
- **Empty-database guard:** a database with **no accounts** never replaces a backup that has some. That run is skipped (`make logs s=backup` says `SKIPPED`), so the backup taken when the stack restarts after a disaster cannot wipe out your only good copy.
- **Safety copy:** `make restore` first saves the current state as `<timestamp>-pre-restore` (the undo). Also one version: the next restore replaces it.
- **Who can read them:** only you. Folders are `700`, files `600`, owned by your user (`BACKUP_UID`/`BACKUP_GID` in `.env`, set by `make env`). You can copy or delete them without `sudo`.
- **Never committed:** `backups/` is in `.gitignore` and `.dockerignore`.
- **Not in the backup:** `.env` (secrets), the TLS certificate (regenerated on start), Prometheus metrics, Grafana (provisioned from the repo), the Docker images. Everything except the data is rebuilt from the repo by `make`.

> **The dumps are secrets.** They contain password hashes, API key hashes and session tokens, plus the data of deleted accounts until the backup is rotated out. Do not send them by chat or email, and do not copy them to a shared folder.

### Commands

| Command | What it does |
|---|---|
| `make backup` | Takes a backup now (the stack must be running) |
| `ls backups/` | Shows the backup (and the safety copy, after a restore) |
| `make restore` | Restores the scheduled backup (asks for confirmation) |
| `make restore b=<folder>` | Restores that folder, e.g. the `-pre-restore` safety copy (undo) |
| `make smoke-restore` | Automated drill: backup, simulated disaster, restore, checks. **Destructive** |
| `make ps` | `backup` must show `healthy` |
| `make logs s=backup` | Backup log (one line per step, errors included) |

---

## 2. Health and status

- The `backup` container is **healthy** when the last scheduled backup succeeded and is not older than two intervals + 15 minutes. `make` waits for it like for every other service.
- The **status page** (`PUBLIC_ORIGIN/status`, login `STATUS_PAGE_USER` / `STATUS_PAGE_PASSWORD` from `.env`) shows *Backups: Up/Down* and the time of the last successful backup, next to every other service.
- Both read `backups/.status/status.json` (timestamps only). `web` mounts only that subfolder, read-only: it never sees the dumps.

---

## 3. How the restore works

`make restore` runs `scripts/restore.sh`. In order:

1. **Checks the folder name** (only `YYYYMMDDTHHMMSSZ` or `...Z-pre-restore`) and the **checksums**. A damaged backup stops here, nothing changed.
2. **Asks for confirmation** (type `yes`). `CONFIRM=yes make restore` skips it.
3. **Starts the stack** if it is not running, then takes a **safety backup** of the current state: `backups/<timestamp>-pre-restore/`. That is your undo.
4. **Stops `web`, `realtime` and `backup`**, so nothing writes during the restore. nginx answers 502 meanwhile.
5. **Database:** drops the `public` schema and loads the dump **in one transaction**. If anything fails, PostgreSQL rolls back and the database is exactly as before. Runs as the owner user (only the restore needs it).
6. **Avatars:** extracted to a staging folder first; the current files are replaced only if the extraction worked.
7. **Starts everything again.** `migrate` applies any migration newer than the backup, so an old backup still works with the current code.

The host reads the backup files (they are yours) and streams them to two one-shot containers (`restore-db`, `restore-avatars`) on stdin. No password appears on a command line.

**Undo a restore:** `make restore b=<timestamp>-pre-restore` (the script prints the exact command at the end).

---

## 4. Disaster recovery procedures

Each scenario starts from a terminal in the repository folder. Check the result in the browser at `PUBLIC_ORIGIN` and on the status page.

### A. Data deleted or corrupted by mistake (stack still running)

```bash
ls -l backups/                    # the backup's time must be BEFORE the mistake
make restore                      # type yes
```

> **Act within one interval (6 h by default).** There is only one version: the next scheduled backup copies the mistake and replaces the good one. If it is close, stop the backups first: `docker compose stop backup`.

### B. Database volume lost (`make clean`, disk replaced, volume deleted)

`./backups` is not a Docker volume, so it is still there.

```bash
make                              # empty database; the backup service logs SKIPPED and keeps your backup
make restore                      # type yes
```

The guard only protects a backup that **has accounts**. If the last backup was taken before anyone registered, there is nothing to lose anyway.

### C. Whole machine lost, or a new machine

Only works if you copied `./backups` somewhere else before (another disk, your own cloud). See section 5.

```bash
git clone <repo> && cd 42_ft_transcendence
mkdir -p backups && cp -a /path/to/copy/20261213T120000Z backups/
chmod 700 backups && chmod -R go-rwx backups/20261213T120000Z
make                              # also creates .env with NEW secrets: fine, the dump holds no role passwords
make restore
```

What changes after a restore on a new machine: users keep their passwords (hashes are in the dump), but the new `BETTER_AUTH_SECRET` invalidates every session: **everyone logs in again**. Set `TMDB_READ_ACCESS_TOKEN` and the OAuth keys in the new `.env` by hand.

### D. A backup is damaged

`make restore` stops at the checksum step and changes nothing. With one version there is no older backup: use your own off-disk copy (section 5), or the `-pre-restore` copy if it is recent enough.

### E. The database is so broken that the safety backup fails

```bash
SKIP_SAFETY_BACKUP=1 make restore
```

Only when you are sure the current data has nothing worth keeping.

### Tested from a clean clone (the drill)

The CI job "Docker stack" runs this on every pull request, on a clean runner:

```bash
make                  # clean clone: builds, starts, first backup
make smoke            # status page and backup checks included
make smoke-restore    # backup -> delete a row and an avatar, add a table -> restore -> all checked
```

To do it by hand (the demo of #61):

1. Open `PUBLIC_ORIGIN/status` and log in: every service *Up*, *Last backup* a few minutes ago.
2. `docker compose stop realtime`, wait for the page to refresh (30 s): *Real-time: Down*. Grafana fires `ServiceDown` after its 1 minute `for`. `make` to bring it back.
3. `make backup`, then `ls -l backups/`.
4. Delete something in the app (a list entry, your avatar), then `make restore` and type `yes`. Reload the app: it is back.

---

## 5. Limits and good practice

- **Copies on the same disk are not a full disaster recovery.** `./backups` survives `make clean`, not a dead disk. For real data, copy the newest folder to another disk from time to time: `cp -a backups/<timestamp> /media/usb/juno/` (keep the permissions).
- **`make fclean` deletes `./backups`**. Copy what you want to keep first.
- **Restore point:** at most one interval of data is lost (6 h by default). Lower `BACKUP_INTERVAL_MINUTES` in `.env` and run `make` to change it.
- **One version means one chance.** A mistake noticed after the next backup is in the backup too. For a demo or a risky change, copy the folder somewhere first.
- **Restore is evaluation mode only.** It refuses to run while `make dev` is up (the dev stack uses another avatars volume). The dev stack is still backed up, into the same folder.
- **Rootless Docker** (42 clusters): works the same; `BACKUP_UID` is `0` there, which is your own user on the host.
- Running `docker compose up` **without `make`** on a fresh clone: Docker creates `./backups` as root and the backup fails (`make logs s=backup`: "not writable"). Run `make env` once, or `sudo rm -r backups && make`.

---

## 6. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `make` fails with `backup` unhealthy | `make logs s=backup` shows the reason. Usual ones: `./backups` not writable (created by Docker as root: `sudo chown -R "$(id -u):$(id -g)" backups`), or the disk is full. |
| `pg_dump: error: ... password authentication failed for user "juno_backup"` | `.env` changed and `db-roles` did not run yet: `make`. |
| Status page: *Backups: Down* but `make ps` says healthy | Usually the guard: the database has no accounts and the kept backup is getting old (`make logs s=backup` shows `SKIPPED`). Restore it, or create an account. Otherwise: the page caches for 15 s, reload. |
| `SKIPPED: the database has no accounts` in the log | The guard kept your backup instead of replacing it with an empty database. `make restore` brings the data back. |
| `restore: checksum mismatch` | The backup is damaged (copied badly, disk error). Use another one. |
| `restore: the dev stack is running` | `make dev-down`, then `make`, then `make restore`. |
| `database restore failed and was rolled back` | Nothing changed. The error from PostgreSQL is printed above. `make` starts the app again. |
| Every user is logged out after a restore | Normal if `BETTER_AUTH_SECRET` differs from the machine where the backup was taken (scenario C). |
