#!/bin/sh
# Acceptance test for the Better Auth allowlist (#216) against a running JUNO stack.
# Calls every path Better Auth has, with GET and POST, and checks that only the
# allowlist (POST /api/auth/sign-out, and for OAuth #126 POST /api/auth/sign-in/social
# and GET /api/auth/callback/intra42) reaches Better Auth; everything else is 404.
# Then tries other spellings of the paths (//, %2F, trailing /, case, ..) and
# checks that logout still works for a real user.
set -eu

name="better-auth-routes"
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

dist="node_modules/better-auth/dist"
[ -d "$dist" ] || { echo "$name: $dist missing (run 'npm ci')" >&2; exit 1; }

origin="https://localhost:${https_port}"
tmp="$(mktemp -d)"
suffix="$(printf '%s%s' "$(date +%s)" "$$" | tail -c 10)"
user="bar_${suffix}"
password="smoke-pass-216"

sql() {
	docker compose exec -T postgres sh -c \
		'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tAc "$1"' sh "$1"
}

cleanup() {
	sql "DELETE FROM \"user\" WHERE username = '$user';" >/dev/null 2>&1 || true
	rm -rf "$tmp"
}
trap cleanup EXIT

docker compose cp nginx:/etc/nginx/certs/cert.pem "$tmp/ca.pem" >/dev/null

# curl with our certificate; prints the HTTP status. --path-as-is sends "..",
# "//" and %XX exactly as written, so the server is the one that sees them.
http() {
	curl -sS --path-as-is --cacert "$tmp/ca.pem" -o "$tmp/body" -D "$tmp/headers" \
		-w '%{http_code}' -H "Origin: $origin" "$@"
}

# $1 method, $2 path (after the origin). Must answer 404.
expect_404() {
	if [ "$1" = POST ]; then
		status="$(http -X POST -H 'Content-Type: application/json' -d '{}' "$origin$2")"
	else
		status="$(http "$origin$2")"
	fi
	[ "$status" = 404 ] || fail "$1 $2 answered $status, expected 404: $(head -c 200 "$tmp/body")"
}

# $1 method, $2 path, $3 the clean path. Must answer 404, nginx's 400, or a 308 from Next.js
# to exactly the clean path ("//" and a trailing "/" get that redirect before
# our code runs). A redirect reaches nothing: the client must ask again for the
# clean path, and the allowlist checks that request (step 1).
expect_blocked() {
	target="$2"
	for _hop in 1 2 3; do
		if [ "$1" = POST ]; then
			status="$(http -X POST -H 'Content-Type: application/json' -d '{}' "$origin$target")"
		else
			status="$(http "$origin$target")"
		fi
		[ "$status" = 404 ] && return 0
		# nginx refuses some bytes (like %00) with its own 400 page: never reaches web.
		[ "$status" = 400 ] && grep -q '<center>nginx</center>' "$tmp/body" && return 0
		[ "$status" = 308 ] || break
		# Next.js may redirect in steps ("//" -> "/" -> clean). Follow them.
		target="$(sed -n 's/^[Ll]ocation: *//p' "$tmp/headers" | tr -d '\r')"
		target="${target#"$origin"}"
		[ "$target" = "$3" ] && { redirects=$((redirects + 1)); return 0; }
	done
	fail "$1 $2 answered $status (last path '$target'), expected 404 or 308 to $3"
}
redirects=0

# 1. Every path in Better Auth 1.7.29 (core and every plugin, used or not).
#    Path parameters get a value: /callback/:id -> /callback/github.
grep -rhoE 'createAuthEndpoint\(\s*"/[^"]+"' "$dist" | sed -E 's/.*"(\/[^"]+)"/\1/' \
	| sed -e 's/:id/github/g' -e 's/:token/x/g' | sort -u > "$tmp/paths"
# Plugin routes whose path is a variable in the source (jwt, siwe, open-api).
printf '%s\n' /jwks /siwe/nonce /reference /api/reference >> "$tmp/paths"
count="$(wc -l < "$tmp/paths")"
[ "$count" -gt 100 ] || fail "only $count paths found in $dist"
grep -qx '/sign-out' "$tmp/paths" || fail "/sign-out not in the path list"

while read -r path; do
	expect_404 GET "/api/auth$path"
	case "$path" in
		/sign-out|/sign-in/social) ;; # allowlisted for POST: checked below
		*) expect_404 POST "/api/auth$path" ;;
	esac
done < "$tmp/paths"
ok "$count paths: GET and POST answer 404, except POST /sign-out and POST /sign-in/social"

# 2. The allowlisted route itself reaches Better Auth (no session: still 200).
status="$(http -X POST -H 'Content-Type: application/json' -d '{}' "$origin/api/auth/sign-out")"
[ "$status" != 404 ] || fail "POST /api/auth/sign-out answered 404"
ok "POST /api/auth/sign-out reaches Better Auth ($status)"

# 2b. OAuth (#126). Better Auth limits /sign-in/* to 3 requests in 10 seconds
#     per client: on a 429 (a rerun right after this one), wait and try again.
sign_in_social() {
	status="$(http -X POST -H 'Content-Type: application/json' -d "$1" "$origin/api/auth/sign-in/social")"
	if [ "$status" = 429 ]; then
		sleep 11
		status="$(http -X POST -H 'Content-Type: application/json' -d "$1" "$origin/api/auth/sign-in/social")"
	fi
}
# The route reaches Better Auth: our 404 has no body, Better Auth's has JSON.
sign_in_social '{"provider":"intra42","callbackURL":"/"}'
if [ "$status" = 200 ]; then
	grep -q '"url":"https://api.intra.42.fr/oauth/authorize?' "$tmp/body" \
		|| fail "sign-in/social did not return the 42 authorize URL: $(head -c 200 "$tmp/body")"
	expected_redirect="$(printf '%s' "$origin/api/auth/callback/intra42" | sed -e 's/:/%3A/g' -e 's#/#%2F#g')"
	grep -q "redirect_uri=$expected_redirect&" "$tmp/body" \
		|| fail "redirect_uri is not $origin/api/auth/callback/intra42: $(head -c 300 "$tmp/body")"
	grep -q 'code_challenge_method=S256' "$tmp/body" || fail "no PKCE in the 42 authorize URL"
	ok "POST /api/auth/sign-in/social returns the 42 URL (callback $origin/api/auth/callback/intra42, PKCE)"
elif [ "$status" = 404 ] && grep -q PROVIDER_NOT_FOUND "$tmp/body"; then
	ok "POST /api/auth/sign-in/social reaches Better Auth (42 not set up: FT_CLIENT_ID/SECRET empty)"
else
	fail "POST /api/auth/sign-in/social answered $status: $(head -c 200 "$tmp/body")"
fi
# Open redirect: a callback on another site is refused by Better Auth.
sign_in_social '{"provider":"intra42","callbackURL":"https://evil.example/"}'
[ "$status" = 403 ] || fail "sign-in/social with a foreign callbackURL answered $status"
ok "a callbackURL on another site gets 403"
# A callback with a state this browser never started ends on our login page,
# not on Better Auth's /api/auth/error (closed).
status="$(http "$origin/api/auth/callback/intra42?code=x&state=forged")"
location="$(sed -n 's/^[Ll]ocation: *//p' "$tmp/headers" | tr -d '')"
[ "$status" = 302 ] || fail "GET /api/auth/callback/intra42 with a forged state answered $status"
case "$location" in /login?error=*) ;; *) fail "callback error went to '$location', expected /login?error=..." ;; esac
expect_404 POST /api/auth/callback/intra42
expect_404 GET /api/auth/error
ok "forged callback state goes to $location; POST /callback/intra42 and /error are 404"

# 3. Other spellings cannot get around the check. For each path: a double "/",
#    an encoded "/", a trailing "/", other case, an encoded first letter, and
#    ".." from the allowed route to another one.
for path in /sign-out /verify-password /update-user /get-session /is-username-available /list-sessions; do
	rest="${path#/}"
	first="$(printf '%s' "$rest" | cut -c1)"
	hex="$(printf '%s' "$first" | od -An -tx1 | tr -d ' \n')"
	upper="$(printf '%s' "$rest" | tr 'a-z' 'A-Z')"
	for variant in \
		"/api/auth//$rest" \
		"//api/auth/$rest" \
		"/api/auth%2F$rest" \
		"/api/auth%2f$rest" \
		"/api/auth/%2F$rest" \
		"/api/auth/$rest/" \
		"/api/auth/$rest//" \
		"/api/auth/$upper" \
		"/api/AUTH/$rest" \
		"/api/auth/%$hex${rest#?}" \
		"/api/auth/$rest%00" \
		"/api/auth/$rest;x" \
		"/api/auth/sign-out/../$rest" \
		"/api/auth/sign-out/%2e%2e/$rest" \
		"/api/auth/sign-out/..%2F$rest"; do
		# ".." back to /sign-out itself is the allowed route; skip those.
		case "$path:$variant" in /sign-out:/api/auth/sign-out/*) continue ;; esac
		expect_blocked GET "$variant" "/api/auth/$rest"
		expect_blocked POST "$variant" "/api/auth/$rest"
	done
done
ok "encoded, doubled, trailing-slash, case and dot-segment spellings answer 404 ($redirects are 308 to the clean path)"

# 3b. Other methods. The route exports only GET and POST, so Next.js answers
#     405 itself; HEAD goes through the GET handler and the allowlist (404).
for method in PUT PATCH DELETE; do
	for path in /sign-out /update-user /delete-user; do
		status="$(http -X "$method" -H 'Content-Type: application/json' -d '{}' "$origin/api/auth$path")"
		case "$status" in 404|405) ;; *) fail "$method /api/auth$path answered $status" ;; esac
	done
done
status="$(http -I "$origin/api/auth/get-session")"
[ "$status" = 404 ] || fail "HEAD /api/auth/get-session answered $status"
ok "PUT, PATCH and DELETE answer 405, HEAD answers 404"

# 4. A query string does not open a closed route.
expect_404 POST "/api/auth/verify-password?x=/sign-out"
expect_404 POST "/api/auth/verify-password?/api/auth/sign-out"
ok "query strings do not change the path"

# 5. Logout still works: register (auth.api on the server), then sign out
#    through the allowlisted route; the old cookie stops working.
status="$(http -c "$tmp/jar" -X POST "$origin/api/register" -H 'Content-Type: application/json' \
	-d "{\"username\":\"$user\",\"email\":\"$user@example.test\",\"password\":\"$password\"}")"
[ "$status" = 201 ] || fail "register answered $status: $(cat "$tmp/body")"
status="$(http -b "$tmp/jar" "$origin/api/users/$user")"
[ "$status" = 200 ] || fail "session after register answered $status"
cp "$tmp/jar" "$tmp/old-jar"
status="$(http -b "$tmp/jar" -c "$tmp/jar" -X POST -H 'Content-Type: application/json' -d '{}' \
	"$origin/api/auth/sign-out")"
[ "$status" = 200 ] || fail "sign-out answered $status: $(cat "$tmp/body")"
status="$(http -b "$tmp/old-jar" "$origin/api/users/$user")"
[ "$status" = 401 ] || fail "old cookie after sign-out answered $status"
ok "register, then sign-out ends the session (old cookie gets 401)"

# 6. Log in again (auth.api on the server) to show the server calls still work.
status="$(http -c "$tmp/jar" -X POST "$origin/api/login" -H 'Content-Type: application/json' \
	-d "{\"email\":\"$user@example.test\",\"password\":\"$password\"}")"
[ "$status" = 200 ] || fail "login answered $status: $(cat "$tmp/body")"
status="$(http -b "$tmp/jar" "$origin/api/users/$user")"
[ "$status" = 200 ] || fail "session after login answered $status"
ok "login through /api/login still works"

# 7. Link 42 to my account (#128): our POST /api/me/link-42 asks for the password
#    first. Better Auth's own /link-social stays closed (it only checks the session,
#    so a stolen cookie could link someone else's 42 account).
expect_404 POST /api/auth/link-social
link42() {
	status="$(http -X POST "$@" "$origin/api/me/link-42")"
}
link42 -H 'Content-Type: application/json' -d "{\"currentPassword\":\"$password\"}"
[ "$status" = 401 ] || fail "link-42 without a session answered $status"
link42 -b "$tmp/jar" -H 'Content-Type: application/json' -d "{\"currentPassword\":\"$password\"}"
if [ "$status" = 404 ] && grep -q 'not set up' "$tmp/body"; then
	ok "link-42: 401 without a session, 404 when 42 is not set up; /link-social is 404"
else
	# Every try counts against the limit of 5 per minute, the one above included.
	[ "$status" = 200 ] || fail "link-42 with the right password answered $status: $(head -c 200 "$tmp/body")"
	grep -q '"url":"https://api.intra.42.fr/oauth/authorize?' "$tmp/body" \
		|| fail "link-42 did not return the 42 authorize URL: $(head -c 200 "$tmp/body")"
	grep -q "redirect_uri=$(printf '%s' "$origin/api/auth/callback/intra42" | sed -e 's/:/%3A/g' -e 's#/#%2F#g')&" "$tmp/body" \
		|| fail "link-42 redirect_uri is not the intra42 callback"
	grep -qi '^set-cookie: [^=]*state=' "$tmp/headers" \
		|| fail "link-42 did not send the OAuth state cookie"
	link42 -b "$tmp/jar" -H 'Content-Type: text/plain' -d "{\"currentPassword\":\"$password\"}"
	[ "$status" = 415 ] || fail "link-42 with text/plain answered $status"
	link42 -b "$tmp/jar" -H 'Content-Type: application/json' -d '{"currentPassword":"wrong-password"}'
	[ "$status" = 400 ] && grep -q '"currentPassword"' "$tmp/body" \
		|| fail "link-42 with a wrong password answered $status: $(head -c 200 "$tmp/body")"
	link42 -b "$tmp/jar" -H 'Content-Type: application/json' -d '{"currentPassword":"wrong-password"}'
	[ "$status" = 400 ] || fail "link-42 4th try answered $status"
	link42 -b "$tmp/jar" -H 'Content-Type: application/json' -d '{"currentPassword":"wrong-password"}'
	[ "$status" = 400 ] || fail "link-42 5th try answered $status"
	link42 -b "$tmp/jar" -H 'Content-Type: application/json' -d "{\"currentPassword\":\"$password\"}"
	[ "$status" = 429 ] && grep -qi '^retry-after:' "$tmp/headers" \
		|| fail "link-42 6th try in a minute answered $status, expected 429"
	ok "link-42: 401 without a session, 200 with the 42 URL and state cookie, 415, 400 wrong password, 429 after 5 tries; /link-social is 404"
fi

echo "$name: all checks passed"
