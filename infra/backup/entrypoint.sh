#!/bin/sh
# Scheduler of the `backup` container (#61): one backup at start, then one
# every BACKUP_INTERVAL_MINUTES. A loop with sleep instead of cron: cron
# needs root and a daemon, and the interval is all we need. A failed run is
# logged and retried at the next interval; the healthcheck turns the
# container unhealthy, so `make ps`, the status page and Grafana show it.
set -eu

INTERVAL="${BACKUP_INTERVAL_MINUTES:-360}"
case "$INTERVAL" in
	''|*[!0-9]*|0) echo "backup: BACKUP_INTERVAL_MINUTES must be a whole number >= 1 (got '$INTERVAL')" >&2; exit 1 ;;
esac

# `docker compose stop` sends SIGTERM: exit now instead of being killed
# after 10 s. A backup in progress is cut, and its .tmp folder is removed
# by the next run.
trap 'exit 0' TERM INT

echo "backup: every ${INTERVAL} min, one version (each new backup replaces the previous one)"
while :; do
	sh /scripts/backup.sh || true
	# sleep in the background + wait: the trap runs as soon as the signal
	# arrives, not when sleep ends.
	sleep "$((INTERVAL * 60))" &
	wait $!
done
