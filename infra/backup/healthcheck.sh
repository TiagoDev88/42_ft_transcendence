#!/bin/sh
# Docker healthcheck of the `backup` container (#61). Healthy when the last
# scheduled attempt succeeded and is not older than two intervals plus 15
# minutes. Only the status file is read: no database connection, so the
# check is cheap and cannot add load.
set -eu

STATUS=/backups/.status/status.json
INTERVAL="${BACKUP_INTERVAL_MINUTES:-360}"
MAX_AGE=$((INTERVAL * 2 + 15))

[ -f "$STATUS" ] || { echo "no backup yet"; exit 1; }
grep -q '"lastAttemptOk":true' "$STATUS" || { echo "last backup failed (make logs s=backup)"; exit 1; }
# find prints the file only if it was modified less than MAX_AGE minutes ago.
[ -n "$(find "$STATUS" -mmin "-$MAX_AGE")" ] || { echo "last backup is older than $MAX_AGE min"; exit 1; }
