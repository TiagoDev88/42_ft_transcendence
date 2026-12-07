#!/bin/sh
# Acceptance test for the 5-key cap of POST /api/me/api-keys (#44) under
# parallel requests, against a running JUNO stack. Creates throwaway users
# (never the seed or test users) and removes them at the end.
set -eu

name="api-keys-cap"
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
# Usernames are at most 20 characters: "cap_a_" + 10 digits.
suffix="$(printf '%s%s' "$(date +%s)" "$$" | tail -c 10)"
user_a="cap_a_${suffix}"
user_b="cap_b_${suffix}"
password="smoke-pass-44"

# One SQL statement, result only. The database user and name come from the
# container itself, like e2e.sh, not from the host .env.
sql() {
	docker compose exec -T postgres sh -c \
		'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tA' <<EOF
$1
EOF
}

cleanup() {
	sql "DELETE FROM \"user\" WHERE username IN ('$user_a', '$user_b');" >/dev/null 2>&1 || true
	rm -rf "$tmp"
}
trap cleanup EXIT

docker compose cp nginx:/etc/nginx/certs/cert.pem "$tmp/ca.pem" >/dev/null

register() {
	status="$(curl -sS --cacert "$tmp/ca.pem" -o "$tmp/body" -w '%{http_code}' \
		-c "$tmp/$1.jar" -X POST "$origin/api/register" \
		-H 'Content-Type: application/json' \
		-d "{\"username\":\"$1\",\"email\":\"$1@example.test\",\"password\":\"$password\"}")"
	[ "$status" = 201 ] || fail "register $1 answered $status: $(cat "$tmp/body")"
}

# $1 user, $2 how many POSTs at the same time. Prints one status code per line.
parallel_create() {
	i=1
	while [ "$i" -le "$2" ]; do
		curl -sS --cacert "$tmp/ca.pem" -o /dev/null -w '%{http_code}\n' \
			-b "$tmp/$1.jar" -X POST "$origin/api/me/api-keys" \
			-H 'Content-Type: application/json' -d "{\"name\":\"key $i\"}" &
		i=$((i + 1))
	done
	wait
}

keys_in_db() {
	sql "SELECT count(*) FROM api_key k JOIN \"user\" u ON u.id = k.\"userId\" WHERE u.username = '$1';"
}

register "$user_a"
register "$user_b"
ok "created $user_a and $user_b"

# 1. 20 POSTs at once, no keys yet: exactly 5 x 201 and 15 x 409.
parallel_create "$user_a" 20 > "$tmp/run1"
created="$(grep -c '^201$' "$tmp/run1" || true)"
refused="$(grep -c '^409$' "$tmp/run1" || true)"
[ "$created" = 5 ] && [ "$refused" = 15 ] \
	|| fail "20 parallel POSTs: $created x 201, $refused x 409 ($(sort "$tmp/run1" | uniq -c | tr '\n' ' '))"
[ "$(keys_in_db "$user_a")" = 5 ] || fail "database has $(keys_in_db "$user_a") keys, expected 5"
ok "20 parallel POSTs: 5 x 201, 15 x 409, 5 keys in the database"

# 2. Revoke one, then 10 at once: exactly one more fits.
sql "DELETE FROM api_key WHERE id = (SELECT k.id FROM api_key k JOIN \"user\" u ON u.id = k.\"userId\" WHERE u.username = '$user_a' LIMIT 1);" >/dev/null
parallel_create "$user_a" 10 > "$tmp/run2"
created="$(grep -c '^201$' "$tmp/run2" || true)"
[ "$created" = 1 ] || fail "after revoking one, 10 parallel POSTs created $created keys"
[ "$(keys_in_db "$user_a")" = 5 ] || fail "database has $(keys_in_db "$user_a") keys, expected 5"
ok "after revoking one, 10 parallel POSTs: 1 x 201, still 5 keys"

# 3. Two users at the same time: the lock is per user, each gets their own 5.
parallel_create "$user_b" 10 > "$tmp/run3" &
parallel_create "$user_a" 10 > "$tmp/run4" &
wait
[ "$(keys_in_db "$user_b")" = 5 ] || fail "$user_b has $(keys_in_db "$user_b") keys, expected 5"
[ "$(keys_in_db "$user_a")" = 5 ] || fail "$user_a has $(keys_in_db "$user_a") keys, expected 5"
grep -qv '^\(201\|409\)$' "$tmp/run3" "$tmp/run4" && fail "unexpected status: $(cat "$tmp/run3" "$tmp/run4" | sort | uniq -c | tr '\n' ' ')"
ok "two users in parallel: 5 keys each, only 201 and 409"

echo "$name: all checks passed"
