# syntax=docker/dockerfile:1
# JUNO alert routing (#67). Receives alerts from Prometheus; no published
# port, no internet. Grafana shows its alerts.
#
# Pinned like Prometheus. The default busybox base: the healthcheck needs wget.
ARG ALERTMANAGER_IMAGE=prom/alertmanager:v0.34.1
FROM ${ALERTMANAGER_IMAGE}

# Baked into the image like the Prometheus config: versioned in the repo, no
# host file permissions to get right (rootless Docker included). A change
# needs a rebuild, which `make` does.
COPY alertmanager.yml /etc/alertmanager/alertmanager.yml

# Fails the build on an invalid config, so a mistake breaks `make` and CI,
# not the running stack. Exec form: no shell needed.
RUN ["/bin/amtool", "check-config", "/etc/alertmanager/alertmanager.yml"]
