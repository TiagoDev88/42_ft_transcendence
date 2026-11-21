# 42_ft_transcendence

## Quick start

Requirements: Docker Engine with the Compose v2 plugin, and GNU make.

```bash
make    # creates .env, builds and starts everything, waits until healthy
```

Then open **https://localhost:8443** (self-signed certificate) and set `TMDB_READ_ACCESS_TOKEN` in `.env`.

Developer guide (dev mode, certificates, environment, troubleshooting): [docs/infra/README.md](docs/infra/README.md).
