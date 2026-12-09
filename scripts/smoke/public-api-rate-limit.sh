#!/bin/sh
# Acceptance test for the Public API rate limit (#46) against a running JUNO
# stack: 60 requests per minute per user, counted over all of the user's keys
# together (auth D-3). Creates throwaway users (never the seed or test users)
# and removes them at the end.
#
# The counters live in the web process's memory, so this test needs fresh
# users: a user that already made requests this minute would fail it.
set -eu

name="public-api-rate-limit"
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
tmp="$(mktemp -d)"
# Usernames are at most 20 characters: "rl_a_" + 10 digits.
suffix="$(printf '%s%s' "$(date +%s)" "$$" | tail -c 10)"
user_a="rl_a_${suffix}"
user_b="rl_b_${suffix}"
user_c="rl_c_${suffix}"
password="smoke-pass-46"

# One SQL statement, result only. The database user and name come from the
# container itself, like e2e.sh, not from the host .env.
sql() {
	docker compose exec -T postgres sh -c \
		'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tAc "$1"' sh "$1"
}

cleanup() {
	# Deleting the users also deletes their API keys (cascade).
	sql "DELETE FROM \"user\" WHERE username IN ('$user_a', '$user_b', '$user_c');" >/dev/null 2>&1 || true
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

register() {
	status="$(http -c "$tmp/$1.jar" -X POST "$origin/api/register" \
		-H 'Content-Type: application/json' \
		-d "{\"username\":\"$1\",\"email\":\"$1@example.test\",\"password\":\"$password\"}")"
	[ "$status" = 201 ] || fail "register $1 answered $status: $(cat "$tmp/body")"
}

# Creates an API key on the website (#44) and prints it. $1 user, $2 key name.
create_key() {
	status="$(http -b "$tmp/$1.jar" -X POST "$origin/api/me/api-keys" \
		-H 'Content-Type: application/json' -d "{\"name\":\"$2\"}")"
	[ "$status" = 201 ] || fail "create key for $1 answered $status: $(cat "$tmp/body")"
	sed -n 's/.*"key":"\([^"]*\)".*/\1/p' "$tmp/body"
}

# One Public API request with a key. Prints the HTTP status.
api() {
	http -H "x-api-key: $1" "$origin/api/lists"
}

register "$user_a"
register "$user_b"
register "$user_c"
key_a1="$(create_key "$user_a" "rate limit 1")"
key_a2="$(create_key "$user_a" "rate limit 2")"
key_b="$(create_key "$user_b" "rate limit")"
key_c="$(create_key "$user_c" "rate limit")"
[ -n "$key_a1" ] && [ -n "$key_a2" ] && [ -n "$key_b" ] && [ -n "$key_c" ] || fail "an API key was not returned"

# 1. 60 requests in a row are allowed, with the limit headers counting down.
#    30 with each of A's two keys: the limit is per user, not per key.
i=1
while [ "$i" -le 60 ]; do
	if [ $((i % 2)) -eq 1 ]; then key="$key_a1"; else key="$key_a2"; fi
	status="$(api "$key")"
	[ "$status" = 200 ] || fail "request $i of 60 answered $status: $(cat "$tmp/body")"
	[ "$(header X-RateLimit-Limit)" = 60 ] || fail "request $i: X-RateLimit-Limit is '$(header X-RateLimit-Limit)', expected 60"
	[ "$(header X-RateLimit-Remaining)" = $((60 - i)) ] ||
		fail "request $i: X-RateLimit-Remaining is '$(header X-RateLimit-Remaining)', expected $((60 - i))"
	i=$((i + 1))
done
ok "60 requests with two keys of one user -> 200, X-RateLimit-Remaining 59 down to 0"

# 2. The 61st request is refused, with either key.
for key in "$key_a1" "$key_a2"; do
	status="$(api "$key")"
	[ "$status" = 429 ] || fail "request 61 answered $status, expected 429: $(cat "$tmp/body")"
done
retry_after="$(header Retry-After)"
case "$retry_after" in
	''|*[!0-9]*) fail "429 without a valid Retry-After header: '$retry_after'" ;;
esac
[ "$retry_after" -ge 1 ] && [ "$retry_after" -le 60 ] || fail "Retry-After is $retry_after, expected 1 to 60"
[ "$(header X-RateLimit-Remaining)" = 0 ] || fail "429: X-RateLimit-Remaining is '$(header X-RateLimit-Remaining)', expected 0"
grep -q '"_":"Too many requests: the limit is 60 per minute' "$tmp/body" || fail "429 body: $(cat "$tmp/body")"
ok "request 61 -> 429 with both keys, Retry-After ${retry_after}s, error in the D-2 format"

# 3. A new key does not reset the count: the limit belongs to the user.
key_a3="$(create_key "$user_a" "rate limit 3")"
status="$(api "$key_a3")"
[ "$status" = 429 ] || fail "a new key of the same user answered $status, expected 429"
ok "a key created after the limit -> still 429"

# 4. Another user is not affected.
status="$(api "$key_b")"
[ "$status" = 200 ] || fail "another user answered $status, expected 200"
[ "$(header X-RateLimit-Remaining)" = 59 ] || fail "another user: X-RateLimit-Remaining is '$(header X-RateLimit-Remaining)', expected 59"
ok "another user -> 200, with their own 60"

# 5. A wrong key answers 401 and is not counted against anyone.
status="$(api "juno_not_a_real_key")"
[ "$status" = 401 ] || fail "a wrong key answered $status, expected 401"
ok "a wrong key -> 401"

# 6. 70 requests at the same moment: exactly 60 pass, 10 get 429, no other answer.
: >"$tmp/codes"
i=1
while [ "$i" -le 70 ]; do
	curl -sS --cacert "$tmp/ca.pem" -o /dev/null -w '%{http_code}\n' \
		-H "x-api-key: $key_c" "$origin/api/lists" >>"$tmp/codes" &
	i=$((i + 1))
done
wait
allowed="$(grep -c '^200$' "$tmp/codes" || true)"
refused="$(grep -c '^429$' "$tmp/codes" || true)"
[ "$allowed" = 60 ] && [ "$refused" = 10 ] ||
	fail "70 parallel requests: $allowed x 200 and $refused x 429, expected 60 and 10 ($(sort "$tmp/codes" | uniq -c | tr -s ' \n' ' '))"
ok "70 requests at the same moment -> exactly 60 x 200 and 10 x 429"

echo "$name: all checks passed"
