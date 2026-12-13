#!/bin/sh
# Avatars half of the restore (#61). Runs in the one-shot `restore-avatars`
# container with the archive on stdin, as uid 1000 (`node` in the web
# image), so the restored files belong to the user that serves and deletes
# them. No network: it only touches the avatars volume.
#
# The archive is extracted into a staging folder first. The current files
# are replaced only when the extraction succeeded, so a corrupt archive
# leaves the avatars as they were.
set -eu

cd /avatars
staging=.restore-staging
rm -rf "$staging"
mkdir "$staging"

if ! tar --extract --gzip --file=- --no-same-owner -C "$staging"; then
	rm -rf "$staging"
	echo "restore-avatars: the archive could not be extracted; avatars unchanged" >&2
	exit 1
fi

find . -mindepth 1 -maxdepth 1 ! -name "$staging" -exec rm -rf {} +
find "$staging" -mindepth 1 -maxdepth 1 -exec mv -t . {} +
rmdir "$staging"
echo "restore-avatars: $(find . -type f | wc -l | tr -d ' ') file(s) restored"
