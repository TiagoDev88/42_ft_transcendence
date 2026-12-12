#!/bin/sh
# Acceptance test for the nginx rate limits (#196) against a running JUNO stack:
#   - POST /api/friends/requests: 10 per minute per session, burst 10
#   - POST /api/messages: 30 per minute per session, burst 20 (GET is not limited)
#   - POST /api/register: 30 per minute per IP, burst 40 (config check only)
# Over the limit nginx answers 429 itself, in the D-2 format, with Retry-After 60.
#
# Every request here has an empty JSON body, so the app answers 400 and writes
# nothing: only nginx's decision is tested. Creates two throwaway users (never
# the seed or test users) and removes them at the end. Their sessions are new,
# so their buckets are empty, and the other smoke scripts are not affected.
#
# The register limit is per IP, and every client reaches nginx with the same IP:
# filling it here would block the other scripts for a minute. So it is only
# checked in the rendered config (manual test: see the PR of #196).
set -eu

name="nginx-rate-limit"
fail() { echo "$name: FAIL: $*" >&2; exit 1; }
ok() { echo "$name: ok - $*"; }

[ -f .env ] || { echo "$name: .env missing (run 'make env')" >&2; exit 1; }

https_port="$(sed -n 's/^HTTPS_PORT=//p' .env | tail -n 1)"
case "$https_port" in
	''|*[!0-9]*) echo "$name: invalid or missing HTTPS_PORT in .env" >&2; exit 1 ;;
esac

for service in nginx web postgres; do
	if [ -z "$(docker compose ps -q "$service")" ]; then
		echo "$name: service '$service' is not running (run 'make' first)" >&2
		exit 1
	fi
done

origin="https://localhost:${https_port}"
started="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
tmp="$(mktemp -d)"
# Usernames are at most 20 characters: "rl_a_" + 10 digits.
suffix="$(printf '%s%s' "$(date +%s)" "$$" | tail -c 10)"
user_a="rl_a_${suffix}"
user_b="rl_b_${suffix}"
password="smoke-pass-nginx-rl"

# One SQL statement, result only. The database user and name come from the
# container itself, like e2e.sh, not from the host .env.
sql() {
	docker compose exec -T postgres sh -c \
		'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tAc "$1"' sh "$1"
}

cleanup() {
	sql "DELETE FROM \"user\" WHERE username IN ('$user_a', '$user_b');" >/dev/null 2>&1 || true
	rm -rf "$tmp"
}
trap cleanup EXIT

docker compose cp nginx:/etc/nginx/certs/cert.pem "$tmp/ca.pem" >/dev/null

# curl with our certificate. Prints the HTTP status; body in $tmp/body, headers in $tmp/headers.
http() {
	curl -sS --cacert "$tmp/ca.pem" -o "$tmp/body" -D "$tmp/headers" -w '%{http_code}' "$@"
}

# The value of one response header of the last request (case-insensitive name).
header() {
	sed -n "s/^$1: *//Ip" "$tmp/headers" | tr -d '\r' | tail -n 1
}

# Registers $1 (email $1@example.test) and keeps its session cookie in $tmp/$1.jar.
register() {
	status="$(http -c "$tmp/$1.jar" -X POST "$origin/api/register" \
		-H 'Content-Type: application/json' \
		-d "{\"username\":\"$1\",\"email\":\"$1@example.test\",\"password\":\"$password\"}")"
	[ "$status" = 201 ] || fail "register $1 answered $status: $(cat "$tmp/body")"
}

# Sends $1 copies of a request at the same moment and prints "<n not 429> <n 429>".
# The other arguments go to curl. The codes are kept in $tmp/codes.
burst() {
	count="$1"; shift
	: >"$tmp/codes"
	i=1
	while [ "$i" -le "$count" ]; do
		curl -sS --cacert "$tmp/ca.pem" -o /dev/null -w '%{http_code}\n' "$@" >>"$tmp/codes" &
		i=$((i + 1))
	done
	wait
	echo "$(grep -vc '^429$' "$tmp/codes" || true) $(grep -c '^429$' "$tmp/codes" || true)"
}

codes() { sort "$tmp/codes" | uniq -c | tr -s ' \n' ' '; }

# The burst must reach the app with a valid session (400 for the empty body),
# not 401: a 401 would mean the cookie was not sent and the IP bucket was used.
only_400_429() {
	if grep -qv '^\(400\|429\)$' "$tmp/codes"; then
		fail "$1: unexpected codes ($(codes)), expected only 400 and 429"
	fi
}

# POST with an empty JSON body as $1: the app answers 400 and changes nothing.
post_as() {
	user="$1"; path="$2"; shift 2
	http -b "$tmp/$user.jar" -X POST "$origin$path" -H 'Content-Type: application/json' -d '{}' "$@"
}

# 0. The limits are in the running config (also the register one, not tested live).
docker compose exec -T nginx nginx -T >"$tmp/nginx-T" 2>/dev/null || fail "nginx -T failed"
for zone in register_ip messages_session friend_request_session; do
	grep -q "limit_req zone=$zone " "$tmp/nginx-T" || fail "no 'limit_req zone=$zone' in the running nginx config"
done
grep -q '^[[:space:]]*limit_req_dry_run on;' "$tmp/nginx-T" && fail "limit_req_dry_run is on: nothing is blocked"
ok "the three limits are in the running config, dry run is off"

register "$user_a"
register "$user_b"

# 1. Friend requests: burst 10 + 1 pass at once, the rest get 429.
result="$(burst 15 -b "$tmp/$user_a.jar" -X POST "$origin/api/friends/requests" \
	-H 'Content-Type: application/json' -d '{}')"
[ "$result" = "11 4" ] ||
	fail "15 parallel friend requests: '$result' (not 429, 429), expected '11 4' ($(codes))"
only_400_429 "friend requests"
ok "15 friend requests at the same moment -> 11 x 400 (app), 4 x 429 (nginx)"

# 2. nginx's 429: D-2 body, Retry-After 60, no-store, security headers.
status="$(post_as "$user_a" /api/friends/requests)"
[ "$status" = 429 ] || fail "friend request after the burst answered $status, expected 429"
[ "$(cat "$tmp/body")" = '{"errors":{"_":"Too many requests. Try again in a minute."}}' ] ||
	fail "429 body: $(cat "$tmp/body")"
[ "$(header Retry-After)" = 60 ] || fail "429: Retry-After is '$(header Retry-After)', expected 60"
[ "$(header Cache-Control)" = no-store ] || fail "429: Cache-Control is '$(header Cache-Control)'"
[ "$(header X-Frame-Options)" = DENY ] || fail "429 without the security headers (X-Frame-Options)"
case "$(header Content-Type)" in
	application/json*) ;;
	*) fail "429: Content-Type is '$(header Content-Type)'" ;;
esac
ok "429 -> D-2 body, Retry-After 60, Cache-Control no-store, security headers"

# 3. Per session: user B (same IP) has their own bucket.
status="$(post_as "$user_b" /api/friends/requests)"
[ "$status" = 400 ] || fail "user B's friend request answered $status, expected 400 (app)"
ok "another session on the same IP -> not limited"

# 4. Chat history (GET) is not limited, even past the POST burst.
result="$(burst 30 -b "$tmp/$user_a.jar" "$origin/api/messages")"
[ "${result#* }" = 0 ] || fail "30 parallel GET /api/messages: '$result' (not 429, 429), expected no 429 ($(codes))"
ok "30 GET /api/messages at the same moment -> no 429"

# 5. Sending messages: burst 20 + 1 pass at once.
result="$(burst 25 -b "$tmp/$user_a.jar" -X POST "$origin/api/messages" \
	-H 'Content-Type: application/json' -d '{}')"
[ "$result" = "21 4" ] ||
	fail "25 parallel POST /api/messages: '$result' (not 429, 429), expected '21 4' ($(codes))"
only_400_429 "messages"
ok "25 messages at the same moment -> 21 x 400 (app), 4 x 429 (nginx)"

# 6. The access log shows the decision, and never the session token.
docker compose logs --no-log-prefix --since "$started" nginx >"$tmp/log" 2>&1
rejected="$(grep -c 'rl=REJECTED' "$tmp/log" || true)"
[ "$rejected" -ge 9 ] || fail "access log: $rejected lines with rl=REJECTED, expected at least 9"
token="$(awk '$6 == "__Secure-better-auth.session_token" { print $7 }' "$tmp/$user_a.jar" | tail -n 1)"
[ -n "$token" ] || fail "no session cookie in $user_a's cookie jar"
grep -qF "$token" "$tmp/log" && fail "the session token appears in the nginx log"
ok "access log: $rejected x rl=REJECTED, no session token"

echo "$name: all checks passed"
