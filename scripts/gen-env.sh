#!/bin/sh
# Creates .env from .env.example and fills the secrets with random values.
#
# - Never overwrites an existing .env: if one exists, only the keys that are
#   missing from it are appended (new variables added to .env.example).
# - Secrets are 64 hex characters from /dev/urandom: URL-safe, so they can be
#   embedded in DATABASE_URL without escaping.
# - .env is created with mode 600 (readable by you only).
# - DEV_UID/DEV_GID and BACKUP_UID/BACKUP_GID follow the Docker mode: 0 with
#   rootless Docker (container root is your user), otherwise your own uid/gid.
set -eu

EXAMPLE=".env.example"
TARGET=".env"
GENERATED_KEYS="POSTGRES_PASSWORD POSTGRES_EXPORTER_PASSWORD POSTGRES_BACKUP_PASSWORD BETTER_AUTH_SECRET INTERNAL_API_SECRET GRAFANA_ADMIN_PASSWORD GRAFANA_SECRET_KEY STATUS_PAGE_PASSWORD"

[ -f "$EXAMPLE" ] || { echo "gen-env: $EXAMPLE not found (run from the repo root)" >&2; exit 1; }

random_secret() {
	od -An -tx1 -N32 /dev/urandom | tr -d ' \n'
}

# POSIX sh has no local variables: use names that the caller does not use.
is_generated() {
	for _gen_key in $GENERATED_KEYS; do
		[ "$_gen_key" = "$1" ] && return 0
	done
	return 1
}

is_rootless_docker() {
	command -v docker >/dev/null 2>&1 &&
		docker info --format '{{.SecurityOptions}}' 2>/dev/null | grep -q 'name=rootless'
}

# Prints the dev uid (-u) or gid (-g) for the current Docker mode.
dev_id() {
	if is_rootless_docker; then printf '0'; else id "$1"; fi
}

# Value to write for a key coming from .env.example.
value_for() {
	_vf_key="$1"
	_vf_default="$2"
	if is_generated "$_vf_key" && [ -z "$_vf_default" ]; then
		random_secret
	elif { [ "$_vf_key" = "DEV_UID" ] || [ "$_vf_key" = "BACKUP_UID" ]; } && [ -z "$_vf_default" ]; then
		dev_id -u
	elif { [ "$_vf_key" = "DEV_GID" ] || [ "$_vf_key" = "BACKUP_GID" ]; } && [ -z "$_vf_default" ]; then
		dev_id -g
	elif [ "$_vf_key" = "HTTPS_PORT" ] && [ -n "${HTTPS_PORT:-}" ]; then
		printf '%s' "$HTTPS_PORT"
	elif [ "$_vf_key" = "PUBLIC_ORIGIN" ] && [ -n "${HTTPS_PORT:-}" ]; then
		# Keep PUBLIC_ORIGIN consistent with an overridden HTTPS_PORT.
		if [ "$HTTPS_PORT" = "443" ]; then printf 'https://localhost'; else printf 'https://localhost:%s' "$HTTPS_PORT"; fi
	else
		printf '%s' "$_vf_default"
	fi
}

umask 077

if [ ! -f "$TARGET" ]; then
	created=1
	: > "$TARGET"
else
	created=0
fi

added=""
while IFS= read -r line || [ -n "$line" ]; do
	case "$line" in
		''|'#'*) continue ;;
	esac
	key="${line%%=*}"
	default="${line#*=}"
	if ! grep -q "^${key}=" "$TARGET"; then
		printf '%s=%s\n' "$key" "$(value_for "$key" "$default")" >> "$TARGET"
		added="$added $key"
	fi
done < "$EXAMPLE"

chmod 600 "$TARGET"

if [ "$created" -eq 1 ]; then
	echo "gen-env: created $TARGET (secrets generated)"
elif [ -n "$added" ]; then
	echo "gen-env: $TARGET exists; appended missing keys:$added"
else
	echo "gen-env: $TARGET is up to date"
fi

# A generated key that exists but is empty (e.g. .env copied by hand from
# .env.example) is never refilled: fail here with a fix instead of letting
# docker compose stop with "run make env" in a loop.
for _key in $GENERATED_KEYS; do
	if grep -q "^${_key}=$" "$TARGET"; then
		echo "gen-env: error: $_key is empty in $TARGET; delete that line and run 'make env' again" >&2
		exit 1
	fi
done

if grep -q '^TMDB_READ_ACCESS_TOKEN=$' "$TARGET"; then
	echo "gen-env: warning: TMDB_READ_ACCESS_TOKEN is empty; catalog features will not work until you set it in $TARGET" >&2
fi
