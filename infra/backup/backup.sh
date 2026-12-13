#!/bin/sh
# One backup run (#61): the database and the avatars, into one folder.
#
# Runs inside the `backup` container (postgres image: pg_dump, GNU tar and
# coreutils), as BACKUP_UID:BACKUP_GID, so the files on the host belong to
# the person who ran `make`. Connects as juno_backup (pg_read_all_data:
# reads every table, cannot write), never as the database owner.
#
# Result: /backups/<UTC timestamp>/ with
#   db.dump          pg_dump custom format (compressed, read by pg_restore)
#   avatars.tar.gz   every file of the avatars volume
#   USERS            number of accounts in the dump (see the guard below)
#   SHA256SUMS       checked by the restore before it changes anything
# The folder is written as .tmp-<timestamp> and renamed only when complete,
# so a crash never leaves a half backup that looks valid.
#
# ONE version only: when a new backup is complete, the previous one is
# deleted. Never before: until the new one is renamed into place, the old
# one is the only copy.
#
# BACKUP_SUFFIX=-pre-restore: the safety copy scripts/restore.sh takes
# before a restore (the undo). Also one version, kept apart from the
# scheduled one, and never picked as "latest" by the restore.
set -eu

BACKUP_ROOT=/backups
AVATARS=/avatars
STATUS_DIR="$BACKUP_ROOT/.status"
SUFFIX="${BACKUP_SUFFIX:-}"

# Dumps contain password hashes, API key hashes and sessions: readable by
# their owner only (folders 700, files 600).
umask 077

log() { printf '%s backup: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

case "$SUFFIX" in
	''|-pre-restore) ;;
	*) log "error: BACKUP_SUFFIX may only be empty or -pre-restore"; exit 1 ;;
esac

# Status for the web status page and the healthcheck. Timestamps only, no
# secret: written 644 so `web` (another uid) can read it through its
# read-only mount of this folder. Atomic: write a temp file, then rename.
write_status() { # ok(true|false) attempt_time
	[ -d "$STATUS_DIR" ] || { log "warning: $STATUS_DIR missing (run make), status not written"; return 0; }
	_last_success="null"
	if [ -s "$STATUS_DIR/last-success" ]; then
		_last_success="\"$(cat "$STATUS_DIR/last-success")\""
	fi
	(
		umask 022
		printf '{"lastAttemptAt":"%s","lastAttemptOk":%s,"lastSuccessAt":%s}\n' \
			"$2" "$1" "$_last_success" > "$STATUS_DIR/.status.json.tmp"
		mv -f "$STATUS_DIR/.status.json.tmp" "$STATUS_DIR/status.json"
	) || log "warning: could not write $STATUS_DIR/status.json"
}

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
attempt_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
name="${stamp}${SUFFIX}"
final="$BACKUP_ROOT/$name"
tmp="$BACKUP_ROOT/.tmp-$name"

fail() {
	log "FAILED: $*"
	rm -rf -- "$tmp"
	# A failed manual backup does not change the scheduled status.
	[ -n "$SUFFIX" ] || write_status false "$attempt_at"
	exit 1
}

if [ ! -d "$BACKUP_ROOT" ] || [ ! -w "$BACKUP_ROOT" ]; then
	fail "$BACKUP_ROOT is not writable by uid $(id -u) (run make, see docs/infra/backup-restore.md)"
fi
[ ! -e "$final" ] || fail "$final already exists (two backups in the same second)"

# Leftovers of a run that was killed mid-way (container stopped, disk full).
for _stale in "$BACKUP_ROOT"/.tmp-*; do
	[ -e "$_stale" ] && [ "$_stale" != "$tmp" ] && rm -rf -- "$_stale"
done

# Number of accounts in the database. The table name comes from the Prisma
# schema (model User, @@map("user")). Prints 0 if the table does not exist.
# A connection error returns 1: never read as "0 accounts".
count_users() {
	_exists="$(psql --no-psqlrc -qtAc "SELECT to_regclass('public.\"user\"') IS NOT NULL")" || return 1
	if [ "$_exists" = "t" ]; then
		psql --no-psqlrc -qtAc 'SELECT count(*) FROM public."user"' || return 1
	else
		echo 0
	fi
}

# The newest scheduled backup folder, or nothing (globs expand sorted, and
# the names sort by date).
previous=""
for _d in "$BACKUP_ROOT"/[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z; do
	[ -d "$_d" ] && previous="$_d"
done

users="$(count_users)" || fail "cannot read the database"

# Guard: with one version only, a backup of an EMPTY database would delete
# the only good copy. That is exactly what happens after a disaster:
# `make clean` (or a lost volume), then `make` starts with an empty database
# and takes a backup at start. So when the database has no account and the
# previous backup has some, keep the previous one and do not back up. This
# is not an error (the container stays healthy and `make` works, so the
# restore can run); the status page shows the age of the kept backup.
if [ -z "$SUFFIX" ] && [ "$users" = "0" ] && [ -n "$previous" ] \
	&& [ "$(cat "$previous/USERS" 2>/dev/null || echo 0)" != "0" ]; then
	log "SKIPPED: the database has no accounts and $(basename "$previous") has $(cat "$previous/USERS")."
	log "Kept it. To get the data back: make restore"
	write_status true "$attempt_at"
	exit 0
fi

mkdir "$tmp" || fail "cannot create $tmp"

log "dumping database ${PGDATABASE:-?} as ${PGUSER:-?}"
# --no-owner/--no-privileges: the restore recreates every object as the
# restoring user, so a dump also restores into a stack with another
# POSTGRES_USER. Roles are not in the dump (they live in the cluster and
# db-roles recreates them on every `make`).
pg_dump --format=custom --no-owner --no-privileges --file="$tmp/db.dump" \
	|| fail "pg_dump exited with an error"

log "archiving avatars"
if [ -d "$AVATARS" ]; then
	# --numeric-owner: the archive keeps the uid of `node` (1000), not a name
	# that does not exist in this image.
	tar --create --gzip --numeric-owner --file="$tmp/avatars.tar.gz" -C "$AVATARS" . \
		|| fail "tar exited with an error"
else
	fail "$AVATARS is not mounted"
fi

printf '%s\n' "$users" > "$tmp/USERS" || fail "cannot write USERS"
(cd "$tmp" && sha256sum db.dump avatars.tar.gz > SHA256SUMS) || fail "sha256sum failed"
mv -- "$tmp" "$final" || fail "cannot rename $tmp"
log "ok: $final ($users accounts, $(du -sh "$final" | cut -f1))"

# One version: the new folder is complete and in place, so every older
# folder of the same kind goes. A failed run exits before this line, so the
# old backup survives any failure.
if [ -n "$SUFFIX" ]; then
	set -- "$BACKUP_ROOT"/*Z-pre-restore
else
	set -- "$BACKUP_ROOT"/[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z
fi
for _old in "$@"; do
	if [ -d "$_old" ] && [ "$_old" != "$final" ]; then
		log "deleting the previous backup $(basename "$_old")"
		rm -rf -- "$_old"
	fi
done

if [ -z "$SUFFIX" ]; then
	(umask 022 && printf '%s\n' "$attempt_at" > "$STATUS_DIR/last-success") 2>/dev/null || true
	write_status true "$attempt_at"
fi
