#!/bin/sh
# Database half of the restore (#61). Runs in the one-shot `restore-db`
# container, started by scripts/restore.sh with the dump on stdin, as the
# database owner (it must drop and recreate every table).
#
# All or nothing: the old schema is dropped and the dump is loaded inside ONE
# transaction (psql --single-transaction + ON_ERROR_STOP). If anything fails,
# PostgreSQL rolls back and the database is exactly as it was before.
#
# The dump is first copied to a file and fully converted to SQL before psql
# starts. Piping pg_restore straight into psql would be unsafe: if pg_restore
# died half-way (truncated or corrupt file), psql would see the end of its
# input and COMMIT a half-restored database.
set -eu

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
umask 077

cat > "$work/db.dump"
[ -s "$work/db.dump" ] || { echo "restore-db: empty input (no dump on stdin)" >&2; exit 1; }
pg_restore --list "$work/db.dump" > /dev/null || { echo "restore-db: not a valid pg_dump archive" >&2; exit 1; }

{
	# Fail instead of waiting forever if something still holds a lock
	# (scripts/restore.sh stops web, realtime and backup first).
	echo "SET lock_timeout = '30s';"
	echo "SET client_min_messages = warning;"
	# Tables, types and migrations created after the backup must go too,
	# not only the objects that are in the dump (what --clean would drop).
	echo "DROP SCHEMA IF EXISTS public CASCADE;"
	echo "CREATE SCHEMA public;"
	pg_restore --no-owner --no-privileges --file=- "$work/db.dump"
} > "$work/restore.sql"

# --output: hide the result rows of the setval() calls; errors still go to
# stderr.
psql --no-psqlrc --quiet --set ON_ERROR_STOP=1 --single-transaction \
	--output=/dev/null --file="$work/restore.sql"
echo "restore-db: database restored"
