#!/bin/sh
# Acceptance test for the avatar (#42) against a running JUNO stack:
# PUT and DELETE /api/me/avatar, GET /avatars/<file>, and DELETE /api/me
# deleting the file. Creates a throwaway user (never the seed or test users)
# and removes it at the end.
#
# Needs the avatars volume in the web container, with AVATAR_DIR set
# (Gabriel's part of #42). Without it, uploads answer 500.
set -eu

name="avatar"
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

avatar_dir="$(docker compose exec -T web sh -c 'printf %s "${AVATAR_DIR:-}"')"
[ -n "$avatar_dir" ] || fail "AVATAR_DIR is not set in the web container (the avatars volume, #42)"

origin="https://localhost:${https_port}"
tmp="$(mktemp -d)"
# Usernames are at most 20 characters: "avatar_" + 10 digits.
suffix="$(printf '%s%s' "$(date +%s)" "$$" | tail -c 10)"
user="avatar_${suffix}"
password="smoke-pass-42"
error_message='"Use a JPG, PNG or WebP image up to 2 MB"'

# One SQL statement, result only. The database user and name come from the
# container itself, like e2e.sh, not from the host .env.
sql() {
	docker compose exec -T postgres sh -c \
		'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tAc "$1"' sh "$1"
}

# Number of avatar files in the volume, and whether one file is there.
file_count() {
	docker compose exec -T web sh -c 'ls -1 "$AVATAR_DIR" 2>/dev/null | wc -l' | tr -d ' '
}
file_exists() {
	docker compose exec -T web sh -c 'test -f "$AVATAR_DIR/$1"' sh "$1"
}

cleanup() {
	# If a step failed halfway: remove the user's current file, then the user.
	image="$(sql "SELECT image FROM \"user\" WHERE username = '$user';" 2>/dev/null || true)"
	case "$image" in
		/avatars/*) docker compose exec -T web sh -c 'rm -f "$AVATAR_DIR/$1"' sh "${image#/avatars/}" >/dev/null 2>&1 || true ;;
	esac
	sql "DELETE FROM \"user\" WHERE username = '$user';" >/dev/null 2>&1 || true
	rm -rf "$tmp"
}
trap cleanup EXIT

docker compose cp nginx:/etc/nginx/certs/cert.pem "$tmp/ca.pem" >/dev/null

# curl with our certificate. Prints the HTTP status; body in $tmp/body, headers in $tmp/headers.
http() {
	curl -sS --cacert "$tmp/ca.pem" -o "$tmp/body" -D "$tmp/headers" -w '%{http_code}' "$@"
}

# PUT a file as the avatar. $1 = file, $2 = name and type for curl.
put_avatar() {
	http -b "$tmp/jar" -X PUT "$origin/api/me/avatar" -F "avatar=@$1;$2"
}

# The "image" of the last JSON answer.
image_of_body() {
	sed -n 's/.*"image":"\([^"]*\)".*/\1/p' "$tmp/body"
}

# Test files: real magic bytes plus padding.
# a.png is a real 1x1 PNG, so next/image's optimizer can decode it (step 5).
printf '\211PNG\r\n\032\n\000\000\000\rIHDR\000\000\000\001\000\000\000\001\010\006\000\000\000\037\025\304\211\000\000\000\rIDATx\234c\370\017\004\000\011\373\003\375\343U\362\234\000\000\000\000IEND\256B`\202' > "$tmp/a.png"
printf '\377\330\377\340' > "$tmp/b.jpg"; head -c 2000 /dev/zero >> "$tmp/b.jpg"
printf '%%PDF-1.7\n' > "$tmp/fake.png"; head -c 2000 /dev/zero >> "$tmp/fake.png"
printf '\211PNG\r\n\032\n' > "$tmp/big.png"; head -c 2097145 /dev/zero >> "$tmp/big.png" # 2 MB + 1 byte

# 1. No session: 401.
status="$(http -X PUT "$origin/api/me/avatar" -F "avatar=@$tmp/a.png;type=image/png")"
[ "$status" = 401 ] || fail "PUT without a session answered $status"
status="$(http -X DELETE "$origin/api/me/avatar")"
[ "$status" = 401 ] || fail "DELETE without a session answered $status"
ok "401 without a session"

# 2. A new user.
status="$(http -c "$tmp/jar" -X POST "$origin/api/register" \
	-H 'Content-Type: application/json' \
	-d "{\"username\":\"$user\",\"email\":\"$user@example.test\",\"password\":\"$password\"}")"
[ "$status" = 201 ] || fail "register answered $status: $(cat "$tmp/body")"
ok "created $user"

# 2b. image only changes through our routes. Better Auth's /update-user is
# closed: with it, a user could point image to another user's file and then
# delete that file with DELETE /api/me/avatar.
status="$(http -b "$tmp/jar" -X POST "$origin/api/auth/update-user" -H "Origin: $origin" \
	-H 'Content-Type: application/json' -d '{"image":"/avatars/00000000-0000-4000-8000-000000000000.png"}')"
[ "$status" = 404 ] || fail "POST /api/auth/update-user answered $status"
[ -z "$(sql "SELECT image FROM \"user\" WHERE username = '$user';")" ] || fail "update-user changed image"
ok "Better Auth's /update-user is closed (404)"

# 3. Bad files: 400 under "avatar", nothing stored.
before="$(file_count)"
status="$(put_avatar "$tmp/fake.png" "type=image/png;filename=photo.png")"
[ "$status" = 400 ] || fail "PDF named .png answered $status"
grep -q "\"avatar\":$error_message" "$tmp/body" || fail "400 body: $(cat "$tmp/body")"
status="$(put_avatar "$tmp/big.png" "type=image/png")"
[ "$status" = 400 ] || fail "2 MB + 1 byte answered $status"
status="$(http -b "$tmp/jar" -X PUT "$origin/api/me/avatar" -H 'Content-Type: application/json' -d '{}')"
[ "$status" = 400 ] || fail "JSON body answered $status"
[ "$(file_count)" = "$before" ] || fail "a refused upload left a file"
[ -z "$(sql "SELECT image FROM \"user\" WHERE username = '$user';")" ] || fail "image set after a refused upload"
ok "PDF as .png, 2 MB + 1 byte and JSON: 400, nothing stored"

# 4. Upload a PNG.
status="$(put_avatar "$tmp/a.png" "type=image/png")"
[ "$status" = 200 ] || fail "PUT answered $status: $(cat "$tmp/body")"
grep -qi '^cache-control: no-store' "$tmp/headers" || fail "missing Cache-Control: no-store"
first="$(image_of_body)"
echo "$first" | grep -Eq '^/avatars/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.png$' \
	|| fail "unexpected image: $(cat "$tmp/body")"
[ "$(sql "SELECT image FROM \"user\" WHERE username = '$user';")" = "$first" ] || fail "database image differs"
file_exists "${first#/avatars/}" || fail "file not in the volume"
ok "PUT 200, $first"

# 5. The file is served with its type and nosniff.
status="$(http -b "$tmp/jar" "$origin$first")"
[ "$status" = 200 ] || fail "GET $first answered $status"
grep -qi '^content-type: image/png' "$tmp/headers" || fail "wrong Content-Type: $(grep -i '^content-type' "$tmp/headers")"
grep -qi '^x-content-type-options: nosniff' "$tmp/headers" || fail "missing nosniff"
cmp -s "$tmp/body" "$tmp/a.png" || fail "served file differs from the upload"
status="$(http -b "$tmp/jar" "$origin/avatars/00000000-0000-4000-8000-000000000000.png")"
[ "$status" = 404 ] || fail "unknown file answered $status"
# Traversal: nginx may refuse it first (400); our route answers 404. Never the file.
for bad in "../../etc/passwd" "..%2F..%2Fetc%2Fpasswd" "%2e%2e%2f%2e%2e%2fetc%2fpasswd"; do
	status="$(http -b "$tmp/jar" --path-as-is "$origin/avatars/$bad")"
	case "$status" in 400|404) ;; *) fail "GET /avatars/$bad answered $status" ;; esac
done
# The pages show avatars through next/image, whose optimizer fetches the file
# without the user's cookie: it must get the file, not a redirect to /login.
encoded="$(printf '%s' "$first" | sed 's#/#%2F#g')"
status="$(http "$origin/_next/image?url=$encoded&w=96&q=75")"
[ "$status" = 200 ] || fail "/_next/image for the avatar answered $status"
grep -qi '^content-type: image/' "$tmp/headers" || fail "/_next/image did not answer an image"
ok "GET serves the file (also through /_next/image); unknown and traversal names are 404"

# 6. Replace it with a JPG: the old file is deleted.
status="$(put_avatar "$tmp/b.jpg" "type=image/jpeg")"
[ "$status" = 200 ] || fail "second PUT answered $status"
second="$(image_of_body)"
case "$second" in /avatars/*.jpg) ;; *) fail "unexpected image: $second" ;; esac
file_exists "${first#/avatars/}" && fail "old file still in the volume"
status="$(http -b "$tmp/jar" "$origin$first")"
[ "$status" = 404 ] || fail "old file still served: $status"
ok "replace: new $second, old file deleted"

# 7. Five uploads at once: one wins, every other file is deleted.
before="$(file_count)"
for i in 1 2 3 4 5; do
	curl -sS --cacert "$tmp/ca.pem" -b "$tmp/jar" -o /dev/null -w '%{http_code}\n' \
		-X PUT "$origin/api/me/avatar" -F "avatar=@$tmp/a.png;type=image/png" > "$tmp/par.$i" &
done
wait
for i in 1 2 3 4 5; do
	[ "$(cat "$tmp/par.$i")" = 200 ] || fail "parallel upload $i answered $(cat "$tmp/par.$i")"
done
current="$(sql "SELECT image FROM \"user\" WHERE username = '$user';")"
file_exists "${current#/avatars/}" || fail "the current file was deleted: $current"
file_exists "${second#/avatars/}" && fail "the replaced file is still there"
[ "$(file_count)" = "$before" ] || fail "parallel uploads left orphan files ($before before, $(file_count) after)"
ok "5 parallel uploads: current file kept, no orphan"

# 8. DELETE: back to null, file gone; a second DELETE is the same 200.
status="$(http -b "$tmp/jar" -X DELETE "$origin/api/me/avatar")"
[ "$status" = 200 ] || fail "DELETE answered $status"
grep -q '^{"image":null}$' "$tmp/body" || fail "DELETE body: $(cat "$tmp/body")"
file_exists "${current#/avatars/}" && fail "file still there after DELETE"
[ -z "$(sql "SELECT image FROM \"user\" WHERE username = '$user';")" ] || fail "image not null after DELETE"
status="$(http -b "$tmp/jar" -X DELETE "$origin/api/me/avatar")"
[ "$status" = 200 ] || fail "second DELETE answered $status"
ok "DELETE 200 {\"image\":null}, twice"

# 9. Upload again, then delete the account: the file goes too.
status="$(put_avatar "$tmp/a.png" "type=image/png")"
[ "$status" = 200 ] || fail "PUT before account delete answered $status"
last="$(image_of_body)"
status="$(http -b "$tmp/jar" -X DELETE "$origin/api/me")"
[ "$status" = 204 ] || fail "DELETE /api/me answered $status"
file_exists "${last#/avatars/}" && fail "avatar file still there after the account was deleted"
ok "DELETE /api/me deletes the avatar file"

echo "$name: all checks passed"
