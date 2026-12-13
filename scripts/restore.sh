#!/bin/sh
# Restores a backup made by the `backup` service (#61). Run with `make restore`
# (newest backup) or `make restore b=<folder>`. Procedure, scenarios and how
# to undo: docs/infra/backup-restore.md.
#
# Order:
#   1. check the folder name and the SHA256SUMS of its files (on the host)
#   2. ask for confirmation (CONFIRM=yes skips it, for scripts and CI)
#   3. start the stack if needed, then take a safety backup of the current
#      state (<timestamp>-pre-restore), so a wrong restore can be undone
#   4. stop web, realtime and backup (nothing writes during the restore)
#   5. database: one transaction (all or nothing), as the owner
#   6. avatars: extracted to a staging folder, then swapped in
#   7. start everything again (migrate applies any migration newer than
#      the backup)
#
# The host reads the backup files (they belong to the user who ran `make`)
# and streams them to the one-shot containers on stdin. No container mounts
# the backups folder except `backup`, and no password goes on a command line.
set -eu

COMPOSE="docker compose"
ROOT=backups
NAME_PATTERN='^[0-9]{8}T[0-9]{6}Z(-pre-restore)?$'

die() { echo "restore: $*" >&2; exit 1; }

# Newest backup folder: the names are UTC timestamps, so the glob (sorted)
# ends with the newest. Prints nothing if there is none.
newest_scheduled() {
	_last=""
	for _d in "$ROOT"/[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z; do
		[ -d "$_d" ] && _last="${_d##*/}"
	done
	printf '%s' "$_last"
}
newest_pre_restore() {
	_last=""
	for _d in "$ROOT"/*Z-pre-restore; do
		[ -d "$_d" ] && _last="${_d##*/}"
	done
	printf '%s' "$_last"
}

[ -f .env ] || die ".env missing: run from the repo root after 'make env'"
[ -d "$ROOT" ] || die "no $ROOT/ folder: no backup was ever taken here"

# The restore targets the evaluation stack: the dev stack uses another
# avatars volume (avatars-dev), which this script would not touch.
case "$($COMPOSE ps --format '{{.Image}}' web 2>/dev/null)" in
	*:dev) die "the dev stack is running; run 'make dev-down' first (restore works on the 'make' stack)" ;;
esac

name="${1:-}"
if [ -z "$name" ]; then
	# Newest scheduled backup. -pre-restore folders are only restored when
	# named, so "make restore" twice never restores the safety copy.
	name="$(newest_scheduled)"
	[ -n "$name" ] || die "no backup in $ROOT/ (make backup takes one now)"
fi
# The name becomes a path: accept our own format only (no ../, no /).
printf '%s\n' "$name" | grep -Eq "$NAME_PATTERN" || die "'$name' is not a backup folder name (ls $ROOT)"
dir="$ROOT/$name"
for f in db.dump avatars.tar.gz SHA256SUMS; do
	[ -f "$dir/$f" ] || die "$dir/$f is missing: incomplete backup"
done

echo "restore: checking $dir/SHA256SUMS"
if command -v sha256sum >/dev/null 2>&1; then
	(cd "$dir" && sha256sum -c --quiet SHA256SUMS) || die "checksum mismatch: the backup is damaged, nothing was changed"
else
	(cd "$dir" && shasum -a 256 -c --quiet SHA256SUMS) || die "checksum mismatch: the backup is damaged, nothing was changed"
fi

if [ "${CONFIRM:-}" != "yes" ]; then
	echo ""
	echo "This REPLACES the current database and avatars with backup $name."
	echo "A safety backup of the current state is taken first."
	[ -t 0 ] || die "not a terminal: run with CONFIRM=yes to skip this question"
	printf 'Type yes to continue: '
	read -r answer
	[ "$answer" = "yes" ] || die "cancelled, nothing was changed"
fi

echo "restore: starting the stack (if it is not running)"
$COMPOSE up --detach --wait >/dev/null || die "the stack does not start: fix that first (make logs)"

echo "restore: safety backup of the current state"
if ! $COMPOSE exec -T -e BACKUP_SUFFIX=-pre-restore backup sh /scripts/backup.sh; then
	if [ "${SKIP_SAFETY_BACKUP:-}" = "1" ]; then
		echo "restore: warning: no safety backup (SKIP_SAFETY_BACKUP=1)" >&2
	else
		die "the safety backup failed, nothing was changed. If the database is broken beyond a dump, run again with SKIP_SAFETY_BACKUP=1"
	fi
fi

echo "restore: stopping web, realtime and backup"
$COMPOSE stop web realtime backup >/dev/null

restart_hint() {
	echo "restore: web, realtime and backup are stopped; run 'make' to start them again" >&2
}
trap restart_hint EXIT

echo "restore: database"
$COMPOSE run --rm --no-deps -T restore-db < "$dir/db.dump" \
	|| die "database restore failed and was rolled back: the database is unchanged"

echo "restore: avatars"
$COMPOSE run --rm --no-deps -T restore-avatars < "$dir/avatars.tar.gz" \
	|| die "avatars restore failed: the database IS restored, the avatars are unchanged (retry: make restore b=$name)"

trap - EXIT
echo "restore: starting the stack again"
$COMPOSE up --detach --wait >/dev/null || die "the stack does not start after the restore (make logs)"

echo ""
echo "restore: done, restored $name"
echo "Undo: make restore b=$(newest_pre_restore)"
