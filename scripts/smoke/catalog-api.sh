#!/bin/sh
# Acceptance test for Advanced search (#220, module #13): Explore, Search by
# name and the genre list, against a running stack, on the real TMDB.
# Same pattern as the team's smoke scripts (users-api.sh, messages-api.sh):
# this file checks the stack and the certificate; catalog-api.mjs runs the checks.
# Usage: make dev (or only postgres migrate web nginx realtime), then
#   sh scripts/smoke/catalog-api.sh
set -eu

[ -f .env ] || { echo "catalog-api: .env missing (run 'make env')" >&2; exit 1; }

https_port="$(sed -n 's/^HTTPS_PORT=//p' .env | tail -n 1)"
case "$https_port" in
	''|*[!0-9]*) echo "catalog-api: invalid or missing HTTPS_PORT in .env" >&2; exit 1 ;;
esac

for service in nginx web postgres realtime; do
	if [ -z "$(docker compose ps -q "$service")" ]; then
		echo "catalog-api: service '$service' is not running (run 'make dev' first)" >&2
		exit 1
	fi
done

ca="$(mktemp)"
trap 'rm -f "$ca"' EXIT
docker compose cp nginx:/etc/nginx/certs/cert.pem "$ca" >/dev/null

NODE_EXTRA_CA_CERTS="$ca" \
	JUNO_TEST_ORIGIN="https://localhost:${https_port}" \
	node scripts/smoke/catalog-api.mjs
