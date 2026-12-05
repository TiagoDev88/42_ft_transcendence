# syntax=docker/dockerfile:1
# JUNO metrics store (#63, ADR-0008). Scrapes web, realtime and itself.
#
# 3.13 is the LTS line (security fixes until July 2027, after the evaluation).
# The default busybox variant, not distroless: the healthcheck needs wget.
ARG PROMETHEUS_IMAGE=prom/prometheus:v3.13.5
FROM ${PROMETHEUS_IMAGE}

# The config is baked into the image, like nginx's: versioned in the repo,
# never edited through the UI, and no host file permissions to get right
# (rootless Docker included). A change needs a rebuild, which `make` does.
COPY prometheus.yml /etc/prometheus/prometheus.yml

# Fails the build on an invalid config, so a YAML mistake breaks `make` and
# CI, not the evaluator's stack at runtime. Exec form: no shell needed.
RUN ["/bin/promtool", "check", "config", "/etc/prometheus/prometheus.yml"]
