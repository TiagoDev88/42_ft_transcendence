#!/bin/sh
# End-to-end smoke test of a running stack (`make` first). Used by CI and
# runnable locally with `make smoke`. Checks, in order:
#   HTTP->HTTPS redirect, TLS policy, web health + DB readiness, blocked
#   internal routes, wss:// with Origin check, network isolation, and data
#   persistence across `docker compose down` / `up`.
#
# Requires: docker compose, curl, node (+ `npm ci` for socket.io-client).
set -eu

[ -f .env ] || { echo "e2e: .env missing (run make env)" >&2; exit 1; }
# shellcheck disable=SC1091
. ./.env

HTTPS="https://localhost:${HTTPS_PORT}"
HTTP="http://localhost:${HTTP_PORT}"
CA="$(mktemp)"
trap 'rm -f "$CA"' EXIT
failures=0

pass() { printf '  ok    %s\n' "$1"; }
fail() { printf '  FAIL  %s (%s)\n' "$1" "$2"; failures=$((failures + 1)); }

expect_code() { # name expected url [curl args...]
	name="$1"; expected="$2"; url="$3"; shift 3
	code="$(curl -s -o /dev/null -w '%{http_code}' --cacert "$CA" "$@" "$url" || true)"
	if [ "$code" = "$expected" ]; then pass "$name"; else fail "$name" "got $code, want $expected"; fi
}

psql_q() {
	docker compose exec -T postgres psql -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"
}

# Trust only the project's own certificate: no -k anywhere.
docker compose cp nginx:/etc/nginx/certs/cert.pem "$CA" >/dev/null

echo "Edge and TLS"
location="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$HTTP/some/path?x=1")"
case "$location" in
	"301 https://localhost:${HTTPS_PORT}/some/path?x=1") pass "http redirects to https (path and query kept)" ;;
	*) fail "http redirects to https" "$location" ;;
esac
if curl -s -o /dev/null --cacert "$CA" --tls-max 1.1 "$HTTPS/" 2>/dev/null; then
	fail "TLS 1.1 rejected" "handshake succeeded"
else
	pass "TLS 1.1 rejected"
fi
expect_code "certificate valid for localhost (verified, no -k)" 200 "$HTTPS/nginx-health"

echo "Web"
expect_code "GET / (Next.js page)" 200 "$HTTPS/"
expect_code "GET /api/health (liveness)" 200 "$HTTPS/api/health"
expect_code "GET /api/health/ready (database reachable)" 200 "$HTTPS/api/health/ready"
expect_code "/api/metrics blocked at the edge" 404 "$HTTPS/api/metrics"
expect_code "/internal/* blocked at the edge" 404 "$HTTPS/internal/events" -X POST

echo "Realtime (wss://)"
if node scripts/smoke/wss-check.mjs "$PUBLIC_ORIGIN" "$CA" | sed 's/^/        /'; then
	pass "socket connects over wss:// and rejects foreign origins"
else
	fail "wss:// check" "see output above"
fi

echo "Isolation"
# `docker port` prints nothing when no port is published (unlike
# `docker compose port`, which prints ":0").
if [ -z "$(docker port "$(docker compose ps -q postgres)")" ]; then
	pass "postgres has no published port"
else
	fail "postgres has no published port" "port is published"
fi
if docker compose exec -T realtime node -e "fetch('https://registry.npmjs.org',{signal:AbortSignal.timeout(3000)}).then(()=>process.exit(0),()=>process.exit(1))"; then
	fail "realtime has no internet access (internal network)" "request succeeded"
else
	pass "realtime has no internet access (internal network)"
fi

echo "Persistence"
marker="smoke-$(date +%s)"
psql_q "CREATE TABLE IF NOT EXISTS _smoke_persistence (marker text); INSERT INTO _smoke_persistence VALUES ('$marker');"
docker compose down >/dev/null 2>&1
docker compose up --detach --wait >/dev/null 2>&1
if [ "$(psql_q "SELECT count(*) FROM _smoke_persistence WHERE marker = '$marker';")" = "1" ]; then
	pass "data survives docker compose down + up"
else
	fail "data survives docker compose down + up" "row not found"
fi
psql_q "DROP TABLE _smoke_persistence;"

echo ""
if [ "$failures" -eq 0 ]; then
	echo "e2e: all checks passed"
else
	echo "e2e: $failures check(s) failed" >&2
	exit 1
fi
