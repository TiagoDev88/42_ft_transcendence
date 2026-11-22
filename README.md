# 42_ft_transcendence

## Quick start

Requirements: Docker Engine with the Compose v2 plugin, GNU make, and curl (for `make smoke`).

```bash
make
```

`make` creates `.env` with generated secrets, builds the images, starts everything and returns once every service is healthy.

Then open **<https://localhost:8443>** (self-signed certificate) and set `TMDB_READ_ACCESS_TOKEN` in `.env`.
`make smoke` checks the running stack end to end, and `make help` lists the other targets.

Developer guide (dev mode, certificates, environment, CI, troubleshooting): [docs/infra/README.md](docs/infra/README.md).
