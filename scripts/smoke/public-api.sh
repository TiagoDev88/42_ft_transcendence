#!/bin/sh
# Acceptance test for the Public API GET routes (#47) against a running JUNO stack.
set -eu

[ -f .env ] || { echo "public-api: .env missing (run 'make env')" >&2; exit 1; }

https_port="$(sed -n 's/^HTTPS_PORT=//p' .env | tail -n 1)"
case "$https_port" in
	''|*[!0-9]*) echo "public-api: invalid or missing HTTPS_PORT in .env" >&2; exit 1 ;;
esac

for service in nginx web postgres; do
	if [ -z "$(docker compose ps -q "$service")" ]; then
		echo "public-api: service '$service' is not running (run 'make dev' first)" >&2
		exit 1
	fi
done

ca="$(mktemp)"
trap 'rm -f "$ca"' EXIT
docker compose cp nginx:/etc/nginx/certs/cert.pem "$ca" >/dev/null

NODE_EXTRA_CA_CERTS="$ca" \
	JUNO_TEST_ORIGIN="https://localhost:${https_port}" \
	node scripts/smoke/public-api.mjs
