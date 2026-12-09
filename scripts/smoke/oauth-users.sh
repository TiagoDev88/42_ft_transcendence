#!/bin/sh
# Acceptance test for users who sign in only with 42 (#126) against a running JUNO stack.
# A real 42 login needs a person on the 42 intra, so this test makes one in the
# database: it registers a user, then turns their password account into a 42
# account (providerId "intra42", no password), as the 42 callback would create it.
# Then it checks the routes that care about the password.
set -eu

name="oauth-users"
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
suffix="$(printf '%s%s' "$(date +%s)" "$$" | tail -c 10)"
user="oau_${suffix}"
password="smoke-pass-126"

sql() {
	docker compose exec -T postgres sh -c \
		'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tAc "$1"' sh "$1"
}

cleanup() {
	sql "DELETE FROM \"user\" WHERE username = '$user';" >/dev/null 2>&1 || true
	rm -rf "$tmp"
}
trap cleanup EXIT

docker compose cp nginx:/etc/nginx/certs/cert.pem "$tmp/ca.pem" >/dev/null 2>&1

http() {
	curl -sS --cacert "$tmp/ca.pem" -o "$tmp/body" -w '%{http_code}' -H "Origin: $origin" "$@"
}

# 1. Register, then make the account a 42-only account.
status="$(http -c "$tmp/jar" -X POST "$origin/api/register" -H 'Content-Type: application/json' \
	-d "{\"username\":\"$user\",\"email\":\"$user@example.test\",\"password\":\"$password\"}")"
[ "$status" = 201 ] || fail "register answered $status: $(cat "$tmp/body")"
changed="$(sql "WITH c AS (UPDATE account SET \"providerId\" = 'intra42', \"accountId\" = '$suffix', password = NULL
	WHERE \"userId\" = (SELECT id FROM \"user\" WHERE username = '$user') RETURNING 1) SELECT count(*) FROM c;")"
[ "$changed" = 1 ] || fail "expected 1 account to change, got $changed"
ok "user $user now has only a 42 account (no password)"

# 2. Change password: 400 with "_", not 500.
status="$(http -b "$tmp/jar" -X PUT "$origin/api/me/password" -H 'Content-Type: application/json' \
	-d "{\"currentPassword\":\"$password\",\"newPassword\":\"another-pass-126\"}")"
[ "$status" = 400 ] || fail "PUT /api/me/password answered $status: $(cat "$tmp/body")"
grep -q '"_":"This account signs in with 42 and has no password"' "$tmp/body" \
	|| fail "unexpected body: $(cat "$tmp/body")"
ok "PUT /api/me/password answers 400 with \"_\" for a 42-only user"

# 3. The old password no longer logs in: there is no password account.
status="$(http -X POST "$origin/api/login" -H 'Content-Type: application/json' \
	-d "{\"email\":\"$user@example.test\",\"password\":\"$password\"}")"
[ "$status" = 401 ] || fail "login with a password for a 42-only user answered $status: $(cat "$tmp/body")"
ok "POST /api/login with a password answers 401"

# 4. The session still works, and the profile is public as usual.
status="$(http -b "$tmp/jar" "$origin/api/users/$user")"
[ "$status" = 200 ] || fail "GET /api/users/$user answered $status"
ok "the session and the profile still work"

# 5. Delete account needs no password: 204, and the 42 account goes with the user.
status="$(http -b "$tmp/jar" -X DELETE "$origin/api/me")"
[ "$status" = 204 ] || fail "DELETE /api/me answered $status: $(cat "$tmp/body")"
left="$(sql "SELECT count(*) FROM account WHERE \"providerId\" = 'intra42' AND \"accountId\" = '$suffix';")"
[ "$left" = 0 ] || fail "the 42 account is still there after DELETE /api/me"
ok "DELETE /api/me answers 204 and removes the 42 account"

echo "$name: all checks passed"
