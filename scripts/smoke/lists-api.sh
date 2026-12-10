#!/bin/sh
# Acceptance test for the Product Base backend (#209): the movie page, the
# lists, the ratings and their live feed events, against a running stack.
# Same pattern as the team's smoke scripts (users-api.sh, messages-api.sh):
# this file checks the stack and the certificate; lists-api.mjs runs the checks.
# Usage: make dev (or only postgres migrate web nginx realtime), then
#   sh scripts/smoke/lists-api.sh
set -eu

[ -f .env ] || { echo "lists-api: .env missing (run 'make env')" >&2; exit 1; }

https_port="$(sed -n 's/^HTTPS_PORT=//p' .env | tail -n 1)"
case "$https_port" in
	''|*[!0-9]*) echo "lists-api: invalid or missing HTTPS_PORT in .env" >&2; exit 1 ;;
esac

for service in nginx web postgres realtime; do
	if [ -z "$(docker compose ps -q "$service")" ]; then
		echo "lists-api: service '$service' is not running (run 'make dev' first)" >&2
		exit 1
	fi
done

ca="$(mktemp)"
trap 'rm -f "$ca"' EXIT
docker compose cp nginx:/etc/nginx/certs/cert.pem "$ca" >/dev/null

NODE_EXTRA_CA_CERTS="$ca" \
	JUNO_TEST_ORIGIN="https://localhost:${https_port}" \
	node scripts/smoke/lists-api.mjs
