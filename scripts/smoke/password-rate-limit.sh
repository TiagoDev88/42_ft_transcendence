#!/bin/sh
# Acceptance test for the limits on password guessing (#227 review) against a
# running JUNO stack:
#   - POST /api/login: 5 tries per minute per email (trim + lower case)
#   - PUT /api/me/password: 5 tries of the current password per minute per user
# Every try counts, before the password is checked, also when requests arrive
# at the same moment. Creates throwaway users (never the seed or test users)
# and removes them at the end.
#
# The counters live in the web process's memory, so this test needs fresh
# users: an email that already had tries this minute would fail it.
set -eu

name="password-rate-limit"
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
# Usernames are at most 20 characters: "pw_a_" + 10 digits.
suffix="$(printf '%s%s' "$(date +%s)" "$$" | tail -c 10)"
user_a="pw_a_${suffix}"
user_b="pw_b_${suffix}"
user_c="pw_c_${suffix}"
user_d="pw_d_${suffix}"
password="smoke-pass-rl"
wrong="wrong-pass-rl"

# One SQL statement, result only. The database user and name come from the
# container itself, like e2e.sh, not from the host .env.
sql() {
	docker compose exec -T postgres sh -c \
		'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tAc "$1"' sh "$1"
}

cleanup() {
	sql "DELETE FROM \"user\" WHERE username IN ('$user_a', '$user_b', '$user_c', '$user_d');" >/dev/null 2>&1 || true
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

# POST /api/login. $1 email, $2 password. Prints the HTTP status.
login() {
	http -X POST "$origin/api/login" -H 'Content-Type: application/json' \
		-d "{\"email\":\"$1\",\"password\":\"$2\"}"
}

# PUT /api/me/password with $1's session. $2 current password. Prints the HTTP status.
change_password() {
	http -b "$tmp/$1.jar" -X PUT "$origin/api/me/password" -H 'Content-Type: application/json' \
		-d "{\"currentPassword\":\"$2\",\"newPassword\":\"new-smoke-pass-rl\"}"
}

# Checks the last answer is the 429 of the limit: Retry-After 1 to 60, D-2 body.
expect_429() {
	[ "$1" = 429 ] || fail "$2 answered $1, expected 429: $(cat "$tmp/body")"
	retry_after="$(header Retry-After)"
	case "$retry_after" in
		''|*[!0-9]*) fail "$2: 429 without a valid Retry-After header: '$retry_after'" ;;
	esac
	[ "$retry_after" -ge 1 ] && [ "$retry_after" -le 60 ] || fail "$2: Retry-After is $retry_after, expected 1 to 60"
	grep -q '^{"errors":{"_":"Too many requests: the limit is 5 per minute' "$tmp/body" ||
		fail "$2: 429 body: $(cat "$tmp/body")"
}

# Sends $1 copies of a request at the same moment and prints "<n 2xx/4xx> <n 429>".
# $2 is the expected non-429 status, then the curl arguments.
burst() {
	count="$1"; expected="$2"; shift 2
	: >"$tmp/codes"
	i=1
	while [ "$i" -le "$count" ]; do
		curl -sS --cacert "$tmp/ca.pem" -o /dev/null -w '%{http_code}\n' "$@" >>"$tmp/codes" &
		i=$((i + 1))
	done
	wait
	echo "$(grep -c "^$expected\$" "$tmp/codes" || true) $(grep -c '^429$' "$tmp/codes" || true)"
}

register "$user_a"
register "$user_b"
register "$user_c"
register "$user_d"

# 1. Log in: 5 wrong passwords answer 401, then even the right password gets 429.
i=1
while [ "$i" -le 5 ]; do
	status="$(login "$user_a@example.test" "$wrong")"
	[ "$status" = 401 ] || fail "wrong login $i answered $status, expected 401: $(cat "$tmp/body")"
	i=$((i + 1))
done
status="$(login "$user_a@example.test" "$password")"
expect_429 "$status" "login 6 with the right password"
ok "5 wrong logins -> 401, the 6th (right password) -> 429, Retry-After ${retry_after}s, D-2 body"

# 2. Upper case is the same email: no extra tries. (Spaces around the email are
#    refused by the schema with 400 before the limit.)
status="$(login "$(echo "$user_a" | tr '[:lower:]' '[:upper:]')@EXAMPLE.test" "$password")"
expect_429 "$status" "login with the email in upper case"
ok "the same email in upper case -> 429"

# 3. Another email is not affected.
status="$(login "$user_b@example.test" "$password")"
[ "$status" = 200 ] || fail "another user's login answered $status, expected 200: $(cat "$tmp/body")"
ok "another email -> 200"

# 4. An email with no account is limited the same way (the limit does not tell
#    anyone whether an account exists).
i=1
while [ "$i" -le 5 ]; do
	status="$(login "nobody_${suffix}@example.test" "$wrong")"
	[ "$status" = 401 ] || fail "unknown email, try $i answered $status, expected 401"
	i=$((i + 1))
done
status="$(login "nobody_${suffix}@example.test" "$wrong")"
expect_429 "$status" "login 6 with an unknown email"
ok "an email with no account -> 5 x 401, then 429"

# 5. 20 wrong logins at the same moment, mixed case: exactly 5 x 401 and 15 x 429.
email_c="$(echo "$user_c" | tr '[:lower:]' '[:upper:]')@example.test"
result="$(burst 20 401 -X POST "$origin/api/login" -H 'Content-Type: application/json' \
	-d "{\"email\":\"$email_c\",\"password\":\"$wrong\"}")"
[ "$result" = "5 15" ] ||
	fail "20 parallel logins: '$result' (401, 429), expected '5 15' ($(sort "$tmp/codes" | uniq -c | tr -s ' \n' ' '))"
status="$(login "$user_c@example.test" "$password")"
expect_429 "$status" "login of user C after the burst"
ok "20 logins at the same moment -> exactly 5 x 401 and 15 x 429"

# 6. Change password: 5 wrong current passwords answer 400, then the right one gets 429.
i=1
while [ "$i" -le 5 ]; do
	status="$(change_password "$user_a" "$wrong")"
	[ "$status" = 400 ] || fail "wrong current password $i answered $status, expected 400: $(cat "$tmp/body")"
	i=$((i + 1))
done
status="$(change_password "$user_a" "$password")"
expect_429 "$status" "change password 6 with the right current password"
[ "$(header Cache-Control)" = no-store ] || fail "429 on /api/me/password: Cache-Control is '$(header Cache-Control)'"
ok "5 wrong current passwords -> 400, the 6th (right one) -> 429"

# 7. Another user can still change their password.
status="$(change_password "$user_b" "$password")"
[ "$status" = 204 ] || fail "another user's change password answered $status, expected 204: $(cat "$tmp/body")"
ok "another user -> 204"

# 8. 20 wrong current passwords at the same moment: exactly 5 x 400 and 15 x 429.
result="$(burst 20 400 -b "$tmp/$user_d.jar" -X PUT "$origin/api/me/password" \
	-H 'Content-Type: application/json' \
	-d "{\"currentPassword\":\"$wrong\",\"newPassword\":\"new-smoke-pass-rl\"}")"
[ "$result" = "5 15" ] ||
	fail "20 parallel password changes: '$result' (400, 429), expected '5 15' ($(sort "$tmp/codes" | uniq -c | tr -s ' \n' ' '))"
ok "20 password changes at the same moment -> exactly 5 x 400 and 15 x 429"

echo "$name: all checks passed"
