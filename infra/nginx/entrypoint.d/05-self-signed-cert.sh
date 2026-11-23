#!/bin/sh
# Creates a self-signed certificate on first start, stored in the `certs`
# volume. Never committed, never baked into the image.
# To use your own certificate, put cert.pem and key.pem in the volume.
set -eu

CERT_DIR="${CERT_DIR:-/etc/nginx/certs}"
CERT="$CERT_DIR/cert.pem"
KEY="$CERT_DIR/key.pem"
CN="${TLS_COMMON_NAME:-localhost}"

if [ -s "$CERT" ] && [ -s "$KEY" ]; then
	echo "$0: using existing certificate in $CERT_DIR"
	exit 0
fi

SAN="DNS:localhost,IP:127.0.0.1,IP:::1"
[ "$CN" = "localhost" ] || SAN="DNS:$CN,$SAN"

mkdir -p "$CERT_DIR"
umask 077
# ECDSA P-256: small, fast and accepted by every current browser.
# SAN is mandatory: browsers ignore the CN for hostname matching.
openssl req -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 \
	-days 365 \
	-subj "/CN=$CN/O=JUNO dev" \
	-addext "subjectAltName=$SAN" \
	-addext "keyUsage=critical,digitalSignature" \
	-addext "extendedKeyUsage=serverAuth" \
	-keyout "$KEY" -out "$CERT" 2>/dev/null
# nginx reads the key as root (master process) before dropping privileges.
chmod 600 "$KEY"
chmod 644 "$CERT"
echo "$0: generated self-signed certificate for $CN (valid 365 days)"
