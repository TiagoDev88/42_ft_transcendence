#!/bin/sh
# Acceptance test for DELETE /api/me (#167) against a running JUNO stack.
# Creates two throwaway users (never the seed or test users), gives the first
# one a list entry, a rating, an API key, a friend request and messages, deletes
# the account and checks that the old cookie gets 401 and every row is gone.
set -eu

name="delete-account"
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
# Usernames are at most 20 characters: "del_a_" + 10 digits.
suffix="$(printf '%s%s' "$(date +%s)" "$$" | tail -c 10)"
user_a="del_a_${suffix}"
user_b="del_b_${suffix}"
password="smoke-pass-167"
created_title=""

# One SQL statement, result only (no header, no alignment). The database user
# and name come from the container's own environment, like psql_q in e2e.sh,
# so the test works even if the host .env is missing those lines or is different.
sql() {
	docker compose exec -T postgres sh -c \
		'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tAc "$1"' sh "$1"
}

cleanup() {
	# If a step failed halfway, remove what the test created.
	sql "DELETE FROM \"user\" WHERE username IN ('$user_a', '$user_b');" >/dev/null 2>&1 || true
	if [ -n "$created_title" ]; then
		sql "DELETE FROM title WHERE id = $created_title;" >/dev/null 2>&1 || true
	fi
	rm -rf "$tmp"
}
trap cleanup EXIT

docker compose cp nginx:/etc/nginx/certs/cert.pem "$tmp/ca.pem" >/dev/null

# curl with our certificate. Prints the HTTP status; body in $tmp/body, headers in $tmp/headers.
http() {
	curl -sS --cacert "$tmp/ca.pem" -o "$tmp/body" -D "$tmp/headers" -w '%{http_code}' "$@"
}

register() {
	status="$(http -c "$tmp/$1.jar" -X POST "$origin/api/register" \
		-H 'Content-Type: application/json' \
		-d "{\"username\":\"$1\",\"email\":\"$1@example.test\",\"password\":\"$password\"}")"
	[ "$status" = 201 ] || fail "register $1 answered $status: $(cat "$tmp/body")"
}

# Rows that belong to user $1 (an id), one count per table.
counts() {
	sql "SELECT
		(SELECT count(*) FROM \"user\" WHERE id = '$1') || ' ' ||
		(SELECT count(*) FROM session WHERE \"userId\" = '$1') || ' ' ||
		(SELECT count(*) FROM account WHERE \"userId\" = '$1') || ' ' ||
		(SELECT count(*) FROM tracking WHERE \"userId\" = '$1') || ' ' ||
		(SELECT count(*) FROM title_rating WHERE \"userId\" = '$1') || ' ' ||
		(SELECT count(*) FROM api_key WHERE \"userId\" = '$1') || ' ' ||
		(SELECT count(*) FROM friendship WHERE '$1' IN (\"requesterId\", \"addresseeId\")) || ' ' ||
		(SELECT count(*) FROM message WHERE '$1' IN (\"senderId\", \"receiverId\"));"
}

# 1. No session: 401 with the team's error body.
status="$(http -X DELETE "$origin/api/me")"
[ "$status" = 401 ] || fail "DELETE without a session answered $status"
grep -q '"You need to log in"' "$tmp/body" || fail "401 body: $(cat "$tmp/body")"
ok "401 without a session"

# 2. Two new users. A will be deleted; B is A's friend and must survive.
register "$user_a"
register "$user_b"
id_a="$(sql "SELECT id FROM \"user\" WHERE username = '$user_a';")"
id_b="$(sql "SELECT id FROM \"user\" WHERE username = '$user_b';")"
[ -n "$id_a" ] && [ -n "$id_b" ] || fail "test users not found in the database"
ok "created $user_a and $user_b"

# 3. Give A something in every table that hangs from User.
status="$(http -b "$tmp/$user_a.jar" -X POST "$origin/api/friends/requests" \
	-H 'Content-Type: application/json' -d "{\"username\":\"$user_b\"}")"
[ "$status" = 201 ] || fail "friend request answered $status: $(cat "$tmp/body")"

title_id="$(sql "SELECT id FROM title ORDER BY id LIMIT 1;")"
if [ -z "$title_id" ]; then
	# Empty catalog: a fake movie, removed at the end (negative tmdbId never clashes with TMDB).
	title_id="$(sql "INSERT INTO title (\"tmdbId\", title) VALUES (-$$, 'Smoke test #167') RETURNING id;" | head -n 1)"
	created_title="$title_id"
fi
sql "INSERT INTO tracking (\"userId\", \"titleId\", status, \"updatedAt\") VALUES ('$id_a', $title_id, 'watched', now());
	INSERT INTO title_rating (\"userId\", \"titleId\", value, \"updatedAt\") VALUES ('$id_a', $title_id, 4, now());
	INSERT INTO api_key (\"userId\", name, prefix, \"keyHash\") VALUES ('$id_a', 'smoke', 'juno_sm', 'smoke-167-$suffix');
	INSERT INTO message (\"senderId\", \"receiverId\", content) VALUES ('$id_a', '$id_b', 'hi'), ('$id_b', '$id_a', 'hello');" >/dev/null

before="$(counts "$id_a")"
[ "$before" = "1 1 1 1 1 1 1 2" ] || fail "rows before delete: $before (user session account tracking rating apikey friendship message)"
ok "rows before delete: $before"

# 4. Delete A. -b only (no -c): the jar keeps the OLD cookie for step 5.
status="$(http -b "$tmp/$user_a.jar" -X DELETE "$origin/api/me")"
[ "$status" = 204 ] || fail "DELETE answered $status: $(cat "$tmp/body")"
[ ! -s "$tmp/body" ] || fail "204 has a body: $(cat "$tmp/body")"
grep -qi '^set-cookie: __Secure-better-auth\.session_token=;.*Max-Age=0' "$tmp/headers" \
	|| fail "session cookie not cleared: $(grep -i '^set-cookie' "$tmp/headers" || echo 'no Set-Cookie')"
# Same attributes as Better Auth's cookie (from cookie.attributes), SameSite included.
grep -i '^set-cookie: __Secure-better-auth\.session_token=;' "$tmp/headers" | grep -qi 'SameSite=lax' \
	|| fail "cleared cookie without SameSite=Lax: $(grep -i '^set-cookie' "$tmp/headers")"
grep -qi '^cache-control: no-store' "$tmp/headers" || fail "missing Cache-Control: no-store"
ok "204, no body, session cookie cleared"

# 5. The old cookie no longer works.
status="$(http -b "$tmp/$user_a.jar" -X DELETE "$origin/api/me")"
[ "$status" = 401 ] || fail "old cookie on DELETE /api/me answered $status"
status="$(http -b "$tmp/$user_a.jar" "$origin/api/users/$user_b")"
[ "$status" = 401 ] || fail "old cookie on GET /api/users answered $status"
ok "old cookie gets 401"

# 6. Every row of A is gone; B and B's session are still there.
after="$(counts "$id_a")"
[ "$after" = "0 0 0 0 0 0 0 0" ] || fail "rows after delete: $after"
ok "rows after delete: $after"
status="$(http -b "$tmp/$user_b.jar" "$origin/api/users/$user_b")"
[ "$status" = 200 ] || fail "the friend's session broke: $status"
status="$(http -b "$tmp/$user_b.jar" "$origin/api/users/$user_a")"
[ "$status" = 404 ] || fail "deleted user's profile answered $status"
ok "friend unaffected; deleted profile is 404"

# 7. Clean up B through the route too.
status="$(http -b "$tmp/$user_b.jar" -X DELETE "$origin/api/me")"
[ "$status" = 204 ] || fail "deleting $user_b answered $status"

echo "$name: all checks passed"
