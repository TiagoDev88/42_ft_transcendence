#!/bin/sh
# End-to-end smoke test of a running stack (`make` first). Used by CI and
# runnable locally with `make smoke`. Checks, in order:
#   HTTP->HTTPS redirect, TLS policy, database migrations applied, web health
#   + DB readiness, blocked internal routes, wss:// with Origin check, network
#   isolation, internal metrics endpoints, Prometheus scraping every target,
#   alerting (rules loaded, Alertmanager wired, nothing firing), the
#   exporter's read-only database role, Grafana (login, provisioning,
#   security settings), the status page login and checks, the backups (files,
#   permissions, read-only role), and data persistence across
#   `docker compose down` / `up`.
#
# Requires: docker compose and curl. No Node.js on the host.
set -eu

[ -f .env ] || { echo "e2e: .env missing (run make env)" >&2; exit 1; }

# Read one key from .env without sourcing it (sourcing would execute it as
# shell code).
env_get() {
	sed -n "s/^$1=//p" .env | tail -n 1
}

HTTPS_PORT="$(env_get HTTPS_PORT)"
HTTP_PORT="$(env_get HTTP_PORT)"
PUBLIC_ORIGIN="$(env_get PUBLIC_ORIGIN)"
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

# The credentials come from the container's own environment, not from the host.
psql_q() {
	docker compose exec -T postgres sh -c 'psql -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"' sh "$1"
}

# The one-shot migrate service (#74) must have exited 0 and applied every
# migration folder in the repo. Compared with the files, not a fixed number,
# so the check stays right when Gabriela adds a migration.
check_migrations() { # label
	_mig_id="$(docker compose ps -a -q migrate)"
	_mig_exit="$(docker inspect -f '{{.State.ExitCode}}' "$_mig_id" 2>/dev/null || echo none)"
	if [ "$_mig_exit" = "0" ]; then pass "migrate exited 0 ($1)"; else fail "migrate exited 0 ($1)" "exit code: $_mig_exit"; fi
	_mig_want="$(find apps/web/prisma/migrations -mindepth 1 -maxdepth 1 -type d | wc -l | tr -d ' ')"
	_mig_have="$(psql_q "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;" 2>/dev/null || echo 0)"
	if [ "$_mig_want" -gt 0 ] && [ "$_mig_have" = "$_mig_want" ]; then
		pass "all $_mig_want migrations applied ($1)"
	else
		fail "all migrations applied ($1)" "applied $_mig_have, repo has $_mig_want"
	fi
}

# WebSocket handshake through nginx. Prints the HTTP status, then the first
# bytes the server sent (the Engine.IO "open" packet after a 101). The key is
# a fresh random 16-byte nonce, as RFC 6455 section 4.1 requires. A 101 never
# ends on its own: --max-time closes it.
ws_handshake() { # origin
	_ws_out="$(mktemp)"
	_ws_key="$(head -c 16 /dev/urandom | base64)"
	_ws_code="$(curl -s --http1.1 --cacert "$CA" --max-time 3 -o "$_ws_out" -w '%{http_code}' \
		-H "Origin: $1" -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
		-H 'Sec-WebSocket-Version: 13' -H "Sec-WebSocket-Key: $_ws_key" \
		"$HTTPS/socket.io/?EIO=4&transport=websocket" || true)"
	printf '%s %s' "$_ws_code" "$(head -c 64 "$_ws_out" | tr -cd '[:print:]')"
	rm -f "$_ws_out"
}

# The persistence check restarts the stack with `docker compose up`, which
# would silently replace a `make dev` stack with the evaluation one.
case "$(docker compose ps --format '{{.Image}}' web 2>/dev/null)" in
	*:dev) echo "e2e: the dev stack is running; run 'make dev-down && make' first" >&2; exit 1 ;;
	"") echo "e2e: the stack is not running; run 'make' first" >&2; exit 1 ;;
esac

# Trust only the project's own certificate: no -k anywhere.
docker compose cp nginx:/etc/nginx/certs/cert.pem "$CA" >/dev/null

echo "Edge and TLS"
location="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$HTTP/some/path?x=1" || true)"
case "$location" in
	"301 ${PUBLIC_ORIGIN}/some/path?x=1") pass "http redirects to PUBLIC_ORIGIN (path and query kept)" ;;
	*) fail "http redirects to PUBLIC_ORIGIN" "$location" ;;
esac
location="$(curl -s -o /dev/null -w '%{redirect_url}' -H 'Host: evil.example' "$HTTP/" || true)"
case "$location" in
	"${PUBLIC_ORIGIN}/") pass "forged Host header does not change the redirect" ;;
	*) fail "forged Host header does not change the redirect" "$location" ;;
esac
# OpenSSL 3 clients refuse TLS 1.1 by default, so without SECLEVEL=0 this
# check would pass even against a server that accepts TLS 1.1.
if curl -s -o /dev/null --cacert "$CA" --tls-max 1.1 --ciphers 'DEFAULT:@SECLEVEL=0' "$HTTPS/" 2>/dev/null; then
	fail "TLS 1.1 rejected" "handshake succeeded"
else
	pass "TLS 1.1 rejected"
fi
expect_code "certificate valid for localhost (verified, no -k)" 200 "$HTTPS/nginx-health"

echo "Database migrations"
check_migrations "first start"

echo "Web"
# Private pages (#39): without a session cookie the proxy sends the visitor to
# /login and keeps the original path in ?next=.
location="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --cacert "$CA" "$HTTPS/" || true)"
case "$location" in
	"307 "*"/login?next=%2F") pass "GET / without a session redirects to /login" ;;
	*) fail "GET / without a session redirects to /login" "$location" ;;
esac
# /login has no page yet; /terms is a public page that exists.
expect_code "GET /terms (public Next.js page)" 200 "$HTTPS/terms"
expect_code "GET /api/health (liveness)" 200 "$HTTPS/api/health"
expect_code "GET /api/health/ready (database reachable)" 200 "$HTTPS/api/health/ready"
expect_code "/api/metrics blocked at the edge" 404 "$HTTPS/api/metrics"
# nginx decodes the path before matching locations; if it did not, Next.js
# would decode %6D to "m" and serve the metrics.
expect_code "/api/metrics blocked at the edge (URL-encoded path)" 404 "$HTTPS/api/%6Detrics"
expect_code "/internal/* blocked at the edge" 404 "$HTTPS/internal/events" -X POST

echo "Realtime (wss://)"
result="$(ws_handshake "$PUBLIC_ORIGIN")"
case "$result" in
	"101 "*'0{"sid"'*) pass "wss:// upgrade with PUBLIC_ORIGIN reaches Socket.io" ;;
	*) fail "wss:// upgrade with PUBLIC_ORIGIN reaches Socket.io" "$result" ;;
esac
result="$(ws_handshake "https://evil.example")"
case "$result" in
	"400 "*) pass "wss:// upgrade from a foreign Origin is rejected" ;;
	*) fail "wss:// upgrade from a foreign Origin is rejected" "$result" ;;
esac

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

echo "Metrics (internal network only, ADR-0008)"
# Read from the nginx container, which sits on the `backend` network like
# Prometheus and already has curl. The URLs are service names, so these
# requests never pass through nginx itself.
expect_metric() { # name url metric
	if docker compose exec -T nginx curl -fs --max-time 3 "$2" | grep -q "^# TYPE $3 "; then
		pass "$1"
	else
		fail "$1" "$3 not found at $2"
	fi
}
expect_metric "web /api/metrics reachable on the backend network" http://web:3000/api/metrics http_requests_total
expect_metric "realtime /metrics reachable on the backend network" http://realtime:4000/metrics socketio_connected_clients
code="$(docker compose exec -T nginx curl -s -o /dev/null -w '%{http_code}' --max-time 3 \
	-H 'X-Real-IP: 203.0.113.7' http://web:3000/api/metrics || true)"
if [ "$code" = "404" ]; then
	pass "web /api/metrics refuses proxied requests (X-Real-IP)"
else
	fail "web /api/metrics refuses proxied requests (X-Real-IP)" "got $code, want 404"
fi

echo "Prometheus (#63)"
if [ -z "$(docker port "$(docker compose ps -q prometheus)")" ]; then
	pass "prometheus has no published port"
else
	fail "prometheus has no published port" "port is published"
fi
# Instant query through the HTTP API, from the backend network. Prints the
# sample value of a single-value result, or nothing.
prom_query() { # promql
	docker compose exec -T nginx curl -fsG --max-time 3 http://prometheus:9090/api/v1/query \
		--data-urlencode "query=$1" | sed -n 's/.*"value":\[[^,]*,"\([^"]*\)"\].*/\1/p'
}
# Every job in the config must be up. Counted from the file, so a new job
# is checked without editing this test. The first scrape happens up to one
# scrape_interval (15 s) after start: poll for up to 45 s.
prom_want="$(grep -c '^  - job_name:' infra/prometheus/prometheus.yml)"
prom_up=""
i=0
while [ "$i" -lt 15 ]; do
	prom_up="$(prom_query 'count(up == 1)' || true)"
	[ "$prom_up" = "$prom_want" ] && break
	i=$((i + 1))
	sleep 3
done
if [ "$prom_up" = "$prom_want" ]; then
	pass "all $prom_want scrape targets up"
else
	prom_down="$(docker compose exec -T nginx curl -fsG --max-time 3 http://prometheus:9090/api/v1/query \
		--data-urlencode 'query=up == 0' | grep -o '"job":"[^"]*"' | tr '\n' ' ' || true)"
	fail "all $prom_want scrape targets up" "up: ${prom_up:-0}; down: ${prom_down:-none reported}"
fi
# The exporter answers even when it cannot reach the database (pg_up 0), so
# `up` alone would miss a wrong password or a missing role.
if [ "$(prom_query 'pg_up' || true)" = "1" ]; then
	pass "postgres-exporter connected to the database (pg_up 1)"
else
	fail "postgres-exporter connected to the database (pg_up 1)" "pg_up is not 1: make logs s=postgres-exporter"
fi
# up == 1 only proves the scrape worked: also check that web's own metrics
# arrived (not just Prometheus' synthetic series).
if [ -n "$(prom_query 'count(process_cpu_seconds_total{job="web"})' || true)" ]; then
	pass "web metrics stored in Prometheus"
else
	fail "web metrics stored in Prometheus" "no process_cpu_seconds_total{job=\"web\"}"
fi

echo "Alerting (#67)"
if [ -z "$(docker port "$(docker compose ps -q alertmanager)")" ]; then
	pass "alertmanager has no published port"
else
	fail "alertmanager has no published port" "port is published"
fi
if docker compose exec -T nginx curl -fs --max-time 3 -o /dev/null http://alertmanager:9093/-/ready; then
	pass "alertmanager ready on the backend network"
else
	fail "alertmanager ready on the backend network" "make logs s=alertmanager"
fi
# Every rule in the repo must be loaded. Counted from the files, so a new
# rule is checked without editing this test.
rules_want="$(cat infra/prometheus/rules/*.yml | grep -c '^      - alert:')"
rules_got="$(docker compose exec -T nginx curl -fsG --max-time 3 http://prometheus:9090/api/v1/rules \
	--data-urlencode 'type=alert' | grep -o '"type":"alerting"' | wc -l | tr -d ' ' || true)"
if [ "$rules_got" = "$rules_want" ]; then
	pass "all $rules_want alerting rules loaded in Prometheus"
else
	fail "all $rules_want alerting rules loaded in Prometheus" "loaded: ${rules_got:-0}"
fi
# Prometheus discovers Alertmanager from static_configs at start: poll briefly.
am_found=""
i=0
while [ "$i" -lt 5 ]; do
	if docker compose exec -T nginx curl -fs --max-time 3 http://prometheus:9090/api/v1/alertmanagers |
		grep -q '"activeAlertmanagers":\[{"url":"http://alertmanager:9093/'; then
		am_found=1
		break
	fi
	i=$((i + 1))
	sleep 2
done
if [ -n "$am_found" ]; then
	pass "Prometheus sends alerts to alertmanager:9093"
else
	fail "Prometheus sends alerts to alertmanager:9093" "no active Alertmanager in /api/v1/alertmanagers"
fi
# A healthy stack has nothing firing: a rule that fires here is a false
# positive that would also fire during the evaluation.
firing="$(prom_query 'count(ALERTS{alertstate="firing"})' || true)"
if [ -z "$firing" ]; then
	pass "no alert firing on a healthy stack"
else
	firing_names="$(docker compose exec -T nginx curl -fsG --max-time 3 http://prometheus:9090/api/v1/query \
		--data-urlencode 'query=ALERTS{alertstate="firing"}' | grep -o '"alertname":"[^"]*"' | tr '\n' ' ' || true)"
	fail "no alert firing on a healthy stack" "$firing firing: $firing_names"
fi

echo "Database roles (#64)"
_roles_exit="$(docker inspect -f '{{.State.ExitCode}}' "$(docker compose ps -a -q db-roles)" 2>/dev/null || echo none)"
if [ "$_roles_exit" = "0" ]; then pass "db-roles exited 0"; else fail "db-roles exited 0" "exit code: $_roles_exit"; fi
# Least privilege: the exporter's role reads statistics, nothing more.
_role="$(psql_q "SELECT rolsuper::text || ',' || pg_has_role('juno_exporter', 'pg_monitor', 'member')::text FROM pg_roles WHERE rolname = 'juno_exporter';" 2>/dev/null || true)"
if [ "$_role" = "false,true" ]; then
	pass "juno_exporter is pg_monitor and not superuser"
else
	fail "juno_exporter is pg_monitor and not superuser" "rolsuper,pg_monitor = ${_role:-role missing}"
fi
if [ -z "$(docker port "$(docker compose ps -q postgres-exporter)")" ]; then
	pass "postgres-exporter has no published port"
else
	fail "postgres-exporter has no published port" "port is published"
fi

echo "Grafana (#66, #68)"
GRAFANA="$HTTPS/grafana"
GRAFANA_USER="$(env_get GRAFANA_ADMIN_USER)"
GRAFANA_USER="${GRAFANA_USER:-admin}"
GRAFANA_PASSWORD="$(env_get GRAFANA_ADMIN_PASSWORD)"
# Authenticated GET. The credentials reach curl on stdin (-K -), never as
# arguments, so they do not show up in the process list (ps).
grafana_api() { # path
	printf 'user = "%s:%s"\n' "$GRAFANA_USER" "$GRAFANA_PASSWORD" |
		curl -fsS --max-time 5 --cacert "$CA" -K - "$GRAFANA$1"
}
if [ -z "$(docker port "$(docker compose ps -q grafana)")" ]; then
	pass "grafana has no published port"
else
	fail "grafana has no published port" "port is published"
fi
location="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --cacert "$CA" "$GRAFANA" || true)"
case "$location" in
	"301 ${PUBLIC_ORIGIN}/grafana/") pass "/grafana redirects to /grafana/" ;;
	*) fail "/grafana redirects to /grafana/" "$location" ;;
esac
location="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --cacert "$CA" "$GRAFANA/" || true)"
case "$location" in
	"302 "*"/grafana/login") pass "Grafana without a session redirects to its login page" ;;
	*) fail "Grafana without a session redirects to its login page" "$location" ;;
esac
expect_code "Grafana API refuses anonymous requests" 401 "$GRAFANA/api/search"
# A user that does not exist: Grafana's brute-force protection counts failures
# per login name, so failing as the real admin would lock it after a few runs.
expect_code "Grafana refuses wrong credentials" 401 "$GRAFANA/api/search" -u smoke-nobody:wrong
expect_code "Grafana's own /metrics blocked at the edge" 404 "$GRAFANA/metrics"
body="$(curl -fsS --max-time 5 --cacert "$CA" "$GRAFANA/api/health" || true)"
if printf '%s' "$body" | grep -q '"database": *"ok"' && ! printf '%s' "$body" | grep -q '"version"'; then
	pass "Grafana /api/health ok, version hidden"
else
	fail "Grafana /api/health ok, version hidden" "${body:-no response}"
fi
# Log in through the form endpoint, as a browser does, and check the session
# cookie. The JSON body goes to curl on stdin (--data-binary @-).
headers="$(printf '{"user":"%s","password":"%s"}' "$GRAFANA_USER" "$GRAFANA_PASSWORD" |
	curl -s -o /dev/null -D - --max-time 5 --cacert "$CA" -H 'Content-Type: application/json' \
		-H "Origin: $PUBLIC_ORIGIN" --data-binary @- "$GRAFANA/login" | tr -d '\r' || true)"
cookie="$(printf '%s\n' "$headers" | grep -i '^set-cookie: grafana_session=' || true)"
if [ -z "$cookie" ]; then
	fail "Grafana admin login (credentials from .env)" "no session cookie: $(printf '%s' "$headers" | head -n 1)"
elif printf '%s' "$cookie" | grep -qi '; *secure' && printf '%s' "$cookie" | grep -qi '; *httponly' &&
	printf '%s' "$cookie" | grep -qi '; *samesite=strict'; then
	pass "Grafana admin login; session cookie Secure, HttpOnly, SameSite=Strict"
else
	fail "Grafana session cookie Secure, HttpOnly, SameSite=Strict" "$cookie"
fi
# Grafana -> Prometheus over the backend network, with the provisioned uid.
if grafana_api /api/datasources/uid/prometheus/health 2>/dev/null | grep -q '"status": *"OK"'; then
	pass "Grafana datasource 'prometheus' (fixed uid) can query Prometheus"
else
	fail "Grafana datasource 'prometheus' (fixed uid) can query Prometheus" "make logs s=grafana"
fi
# Alertmanager datasource (#67): where the alerts are shown during the demo.
if grafana_api /api/datasources/uid/alertmanager 2>/dev/null | grep -q '"type": *"alertmanager"'; then
	pass "Grafana datasource 'alertmanager' (fixed uid) provisioned"
else
	fail "Grafana datasource 'alertmanager' (fixed uid) provisioned" "make logs s=grafana"
fi
# Every JSON file in the repo must be loaded, by its own uid. Read from the
# files, so a new dashboard is checked without editing this test.
search="$(grafana_api '/api/search?type=dash-db' 2>/dev/null || true)"
for _dash in infra/grafana/dashboards/*.json; do
	_uid="$(sed -n 's/^  "uid": "\(.*\)",$/\1/p' "$_dash")"
	if [ -n "$_uid" ] && printf '%s' "$search" | grep -q "\"uid\": *\"$_uid\""; then
		pass "dashboard $_uid provisioned from $_dash"
	else
		fail "dashboard provisioned from $_dash" "uid '${_uid:-missing}' not found in Grafana"
	fi
done
# Effective settings, as Grafana sees them (admin API). Each section is a flat
# JSON object of strings, so [^}]* stays inside one section.
settings="$(grafana_api /api/admin/settings 2>/dev/null || true)"
grafana_setting() { # section key
	printf '%s' "$settings" | grep -o "\"$1\": *{[^}]*}" | grep -o "\"$2\": *\"[^\"]*\"" | sed 's/.*"\([^"]*\)"$/\1/'
}
expect_setting() { # section key value
	_value="$(grafana_setting "$1" "$2")"
	if [ "$_value" = "$3" ]; then
		pass "Grafana [$1] $2 = $3"
	else
		fail "Grafana [$1] $2 = $3" "got '${_value:-not found}'"
	fi
}
expect_setting users allow_sign_up false
expect_setting auth.anonymous enabled false
expect_setting public_dashboards enabled false
expect_setting snapshots external_enabled false
expect_setting metrics enabled false

echo "Status page and backups (#61)"
# Credentials in a curl config file (600), not on the command line, where
# any user of the machine could read them with ps.
STATUS_AUTH="$(mktemp)"
trap 'rm -f "$CA" "$STATUS_AUTH"' EXIT
printf 'user = "%s:%s"\n' "$(env_get STATUS_PAGE_USER)" "$(env_get STATUS_PAGE_PASSWORD)" > "$STATUS_AUTH"
expect_code "/status without credentials asks for a login" 401 "$HTTPS/status"
expect_code "/status with a wrong password" 401 "$HTTPS/status" -u "admin:wrong-password"
expect_code "/status with STATUS_PAGE_USER/PASSWORD" 200 "$HTTPS/status" -K "$STATUS_AUTH"
expect_code "/api/status without credentials" 401 "$HTTPS/api/status"
status_json="$(curl -fsS --cacert "$CA" -K "$STATUS_AUTH" "$HTTPS/api/status" || true)"
case "$status_json" in
	*'"services":'*'"state":"down"'*) fail "/api/status: no service down" "$(printf '%s' "$status_json" | grep -o '"id":"[a-z]*"[^}]*"state":"down"' | tr '\n' ' ')" ;;
	*'"services":'*) pass "/api/status: no service down" ;;
	*) fail "/api/status: no service down" "no report" ;;
esac
case "$status_json" in
	*'"id":"backups"'*'"lastSuccessAt":"'*) pass "/api/status shows the last backup" ;;
	*) fail "/api/status shows the last backup" "no lastSuccessAt" ;;
esac
case "$status_json" in
	*[Ss]tack*|*Error*|*'"version"'*) fail "/api/status leaks no error details or versions" "$status_json" ;;
	*) pass "/api/status leaks no error details or versions" ;;
esac

backup_health="$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q backup)" 2>/dev/null || echo missing)"
if [ "$backup_health" = "healthy" ]; then pass "backup container healthy"; else fail "backup container healthy" "$backup_health"; fi
if [ -z "$(docker port "$(docker compose ps -q backup)")" ]; then
	pass "backup has no published port"
else
	fail "backup has no published port" "port is published"
fi
# Newest scheduled backup: the names are UTC timestamps, the glob is sorted.
latest=""
for _d in backups/[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z; do
	[ -d "$_d" ] && latest="$_d"
done
if [ -n "$latest" ] && (cd "$latest" && sha256sum -c --quiet SHA256SUMS); then
	pass "a complete backup exists ($latest, checksums ok)"
else
	fail "a complete backup exists" "no valid folder in ./backups (make logs s=backup)"
fi
if [ -n "$latest" ]; then
	_perms="$(stat -c '%a %u' backups "$latest" "$latest/db.dump" | tr '\n' ' ')"
	_me="$(id -u)"
	if [ "$_perms" = "700 $_me 700 $_me 600 $_me " ]; then
		pass "backups are 700/600 and belong to you"
	else
		fail "backups are 700/600 and belong to you" "mode uid: $_perms(you are $_me)"
	fi
fi
_scheduled=0
for _d in backups/[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z; do
	[ -d "$_d" ] && _scheduled=$((_scheduled + 1))
done
if [ "$_scheduled" = "1" ]; then pass "one backup version kept"; else fail "one backup version kept" "$_scheduled scheduled folders"; fi
if git check-ignore -q backups/x; then pass "backups/ is ignored by Git"; else fail "backups/ is ignored by Git" "not in .gitignore"; fi
_web_sees="$(docker compose exec -T web sh -c 'ls -A /backup-status' 2>/dev/null | sort | tr '\n' ' ')"
if [ "$_web_sees" = "last-success status.json " ]; then
	pass "web sees the backup status, not the dumps"
else
	fail "web sees the backup status, not the dumps" "/backup-status: ${_web_sees:-unreadable}"
fi
_role="$(psql_q "SELECT rolsuper::text || ',' || pg_has_role('juno_backup', 'pg_read_all_data', 'member')::text FROM pg_roles WHERE rolname = 'juno_backup';" 2>/dev/null || true)"
if [ "$_role" = "false,true" ]; then
	pass "juno_backup is pg_read_all_data and not superuser"
else
	fail "juno_backup is pg_read_all_data and not superuser" "rolsuper,pg_read_all_data = ${_role:-role missing}"
fi
if docker compose exec -T backup psql -qc 'CREATE TABLE _smoke_backup_write (i int);' >/dev/null 2>&1; then
	docker compose exec -T postgres sh -c 'psql -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DROP TABLE _smoke_backup_write"' >/dev/null 2>&1 || true
	fail "juno_backup cannot write" "CREATE TABLE succeeded"
else
	pass "juno_backup cannot write"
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
# migrate ran again on `up`: with nothing pending it must still exit 0.
check_migrations "restart, nothing pending"
psql_q "DROP TABLE _smoke_persistence;"

echo ""
if [ "$failures" -eq 0 ]; then
	echo "e2e: all checks passed"
else
	echo "e2e: $failures check(s) failed" >&2
	exit 1
fi
