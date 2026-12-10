#!/bin/sh
# Acceptance test for the Public API documentation (#49) against a running
# JUNO stack, through nginx: the Swagger UI page at /api/docs, its files and
# the OpenAPI document. No user, no key, no session: the page is open.
set -eu

name="api-docs"
fail() { echo "$name: FAIL: $*" >&2; exit 1; }
ok() { echo "$name: ok - $*"; }

[ -f .env ] || { echo "$name: .env missing (run 'make env')" >&2; exit 1; }

https_port="$(sed -n 's/^HTTPS_PORT=//p' .env | tail -n 1)"
case "$https_port" in
	''|*[!0-9]*) echo "$name: invalid or missing HTTPS_PORT in .env" >&2; exit 1 ;;
esac

for service in nginx web; do
	if [ -z "$(docker compose ps -q "$service")" ]; then
		echo "$name: service '$service' is not running (run 'make' first)" >&2
		exit 1
	fi
done

origin="https://localhost:${https_port}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

docker compose cp nginx:/etc/nginx/certs/cert.pem "$tmp/ca.pem" >/dev/null

# $1 path. Saves the body in $tmp/body and the headers in $tmp/headers
# (lowercase names), and prints the status. No cookie, no key.
get() {
	curl -sS --cacert "$tmp/ca.pem" -o "$tmp/body" -D "$tmp/raw" -w '%{http_code}' "$origin$1"
	tr -d '\r' < "$tmp/raw" | tr 'A-Z' 'a-z' > "$tmp/headers"
}

# $1 header name (lowercase), $2 expected value (lowercase).
has_header() {
	grep -qx "$1: $2" "$tmp/headers" || fail "$path: no '$1: $2' header"
}

# --- The page: open to anyone, only our own scripts ---
path=/api/docs
status="$(get "$path")"
[ "$status" = 200 ] || fail "$path answered $status without a session (expected 200, not a redirect to /login)"
has_header content-type "text/html; charset=utf-8"
grep -q "^content-security-policy: .*script-src 'self';" "$tmp/headers" || fail "$path: no script-src 'self' in its CSP"
grep -q '<div id="swagger-ui">' "$tmp/body" || fail "$path: not the Swagger UI page"
if grep -Eq 'https?://' "$tmp/body"; then fail "$path: loads something from another origin"; fi
ok "$path is open (200, no session) and loads only our own files"

# --- Swagger UI's files, from npm, through nginx ---
for file in swagger-ui.css swagger-ui-bundle.js swagger-init.js; do
	path="/api/docs/$file"
	status="$(get "$path")"
	[ "$status" = 200 ] || fail "$path answered $status"
	[ "$(wc -c < "$tmp/body")" -gt 100 ] || fail "$path is empty"
done
ok "the Swagger UI files answer 200"

# --- The OpenAPI document ---
path=/api/docs/openapi.json
status="$(get "$path")"
[ "$status" = 200 ] || fail "$path answered $status"
has_header content-type "application/json"
grep -q '"openapi":"3.1.0"' "$tmp/body" || fail "$path is not OpenAPI 3.1"
for route in '"/api/lists"' '"/api/lists/{status}"' '"/api/movies/{tmdbId}"' \
	'"/api/lists/{status}/movies"' '"/api/lists/{status}/movies/{tmdbId}"' '"/api/movies/{tmdbId}/rating"'; do
	grep -q "$route:" "$tmp/body" || fail "$path has no $route"
done
grep -q '"name":"x-api-key"' "$tmp/body" || fail "$path does not name the x-api-key header"
ok "$path is OpenAPI 3.1 with the Public API routes and the x-api-key header"

# --- Anything else under /api/docs/ is 404 ---
for path in /api/docs/package.json /api/docs/index.html /api/docs/swagger-ui.js \
	/api/docs/..%2Fpackage.json /api/docs/__proto__ /api/docs/constructor; do
	status="$(get "$path")"
	[ "$status" = 404 ] || fail "$path answered $status (expected 404)"
done
ok "other names under /api/docs/ answer 404"

# --- The API itself still needs a key ---
path=/api/lists
status="$(get "$path")"
[ "$status" = 401 ] || fail "$path answered $status without a key (expected 401)"
ok "the API routes still answer 401 without a key"

echo "$name: all checks passed"
