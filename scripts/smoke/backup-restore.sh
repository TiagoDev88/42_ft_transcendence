#!/bin/sh
# Disaster recovery drill (#61), automated: the demo script of the issue.
# Run with `make smoke-restore` on a running `make` stack. DESTRUCTIVE: it
# restores the backup it takes, so anything written meanwhile is lost (a
# -pre-restore safety copy is kept in ./backups).
#
#   1. write a marker row and a marker avatar
#   2. take a backup (make backup)
#   3. "disaster": delete the row, delete the avatar, add a table that did
#      not exist at backup time
#   4. restore (scripts/restore.sh, the same command a person runs)
#   5. check: row and avatar back, extra table gone, migrations intact,
#      stack healthy
#
# Requires: docker compose. Same conventions as e2e.sh.
set -eu

[ -f .env ] || { echo "smoke-restore: .env missing (run make)" >&2; exit 1; }
case "$(docker compose ps --format '{{.Image}}' web 2>/dev/null)" in
	*:dev) echo "smoke-restore: the dev stack is running; run 'make dev-down && make' first" >&2; exit 1 ;;
	"") echo "smoke-restore: the stack is not running; run 'make' first" >&2; exit 1 ;;
esac

failures=0
pass() { printf '  ok    %s\n' "$1"; }
fail() { printf '  FAIL  %s (%s)\n' "$1" "$2"; failures=$((failures + 1)); }

psql_q() {
	docker compose exec -T postgres sh -c 'psql -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"' sh "$1"
}

marker="restore-$(date +%s)"
# A file name the app could have produced (<uuid>.png). Linux kernel UUID.
avatar="$(cat /proc/sys/kernel/random/uuid).png"

echo "Backup and restore (#61)"
psql_q "CREATE TABLE IF NOT EXISTS _smoke_restore (marker text); INSERT INTO _smoke_restore VALUES ('$marker');" >/dev/null
docker compose exec -T web sh -c "printf 'avatar' > /app/uploads/avatars/$avatar"
migrations_before="$(psql_q 'SELECT count(*) FROM _prisma_migrations;')"

docker compose exec -T backup sh /scripts/backup.sh >/dev/null
pass "backup taken"

# The disaster.
psql_q "DELETE FROM _smoke_restore; CREATE TABLE _smoke_after_backup (i int);" >/dev/null
docker compose exec -T web rm -f "/app/uploads/avatars/$avatar"

if CONFIRM=yes sh scripts/restore.sh; then
	pass "restore (scripts/restore.sh) exited 0"
else
	fail "restore (scripts/restore.sh) exited 0" "see the output above"
fi

check() { # name detail command...
	_name="$1"; _detail="$2"; shift 2
	if "$@"; then pass "$_name"; else fail "$_name" "$_detail"; fi
}
check "deleted row is back" "marker not found" \
	test "$(psql_q "SELECT count(*) FROM _smoke_restore WHERE marker = '$marker';" 2>/dev/null)" = "1"
check "table created after the backup is gone" "still there" \
	test "$(psql_q "SELECT to_regclass('_smoke_after_backup') IS NULL;" 2>/dev/null)" = "t"
check "migration history intact" "count changed" \
	test "$(psql_q 'SELECT count(*) FROM _prisma_migrations;' 2>/dev/null)" = "$migrations_before"
check "deleted avatar is back" "file missing" \
	test "$(docker compose exec -T web cat "/app/uploads/avatars/$avatar" 2>/dev/null)" = "avatar"
_owner="$(docker compose exec -T web stat -c '%u' "/app/uploads/avatars/$avatar" 2>/dev/null || true)"
check "restored avatar belongs to node (1000)" "uid ${_owner:-?}" test "$_owner" = "1000"
# One version of each: the scheduled backup (retaken when the stack came
# back) and the safety copy of this restore.
_count() { # glob suffix
	_n=0
	for _d in backups/[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z"$1"; do
		[ -d "$_d" ] && _n=$((_n + 1))
	done
	echo "$_n"
}
check "one scheduled backup and one safety copy" "scheduled $(_count ''), pre-restore $(_count -pre-restore)" \
	test "$(_count '')$(_count -pre-restore)" = "11"
_unhealthy="$(docker compose ps --format '{{.Service}} {{.Health}}' | grep -v -e ' healthy$' -e ' $' || true)"
check "every service healthy after the restore" "$_unhealthy" test -z "$_unhealthy"

# Clean up the markers (the -pre-restore copy stays in ./backups).
psql_q "DROP TABLE IF EXISTS _smoke_restore;" >/dev/null
docker compose exec -T web rm -f "/app/uploads/avatars/$avatar"

echo ""
if [ "$failures" -eq 0 ]; then
	echo "smoke-restore: all checks passed"
else
	echo "smoke-restore: $failures check(s) failed" >&2
	exit 1
fi
