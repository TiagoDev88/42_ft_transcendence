# syntax=docker/dockerfile:1
# JUNO edge: the only container that publishes ports (ADR-0004).
ARG NGINX_IMAGE=nginx:1.30-trixie
FROM ${NGINX_IMAGE}

# The official image has libssl but not the openssl CLI, which the
# certificate script needs. Not version-pinned on purpose: Debian drops
# superseded versions after security updates, which would break the build.
# hadolint ignore=DL3008
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

# Runs before nginx starts (official entrypoint executes /docker-entrypoint.d/*.sh).
COPY entrypoint.d/05-self-signed-cert.sh /docker-entrypoint.d/
COPY nginx.conf /etc/nginx/nginx.conf
COPY snippets/ /etc/nginx/snippets/
# Rendered by envsubst into /etc/nginx/conf.d/ at start (only defined env vars
# are substituted, so nginx variables such as $host are left untouched).
COPY templates/ /etc/nginx/templates/

RUN chmod 755 /docker-entrypoint.d/05-self-signed-cert.sh \
    && rm -f /etc/nginx/conf.d/default.conf
