# syntax=docker/dockerfile:1
# JUNO dashboards (#66). Served by nginx at /grafana/ behind a login (#68).
#
# 13.3 is the current Grafana line (security fixes until July 2027, after the
# evaluation). The default Alpine image: BusyBox wget for the healthcheck.
ARG GRAFANA_IMAGE=grafana/grafana:13.3.3
FROM ${GRAFANA_IMAGE}

# Datasource, dashboard provider and dashboards are baked into the image, like
# the Prometheus and nginx configs: versioned in the repo, never configured
# through the UI, and no host file permissions to get right (rootless Docker
# included). A change needs a rebuild, which `make` does.
#
# Owned by root and read-only for the grafana user (uid 472): Grafana reads
# these files, it never writes them.
COPY provisioning/ /etc/grafana/provisioning/
COPY dashboards/ /etc/grafana/dashboards/
