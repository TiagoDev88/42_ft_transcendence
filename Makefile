# JUNO - one-command deploy (subject: "a single command to run the project").
#   make         create .env if missing, build and start everything
#   make help    list the targets
#
# Every target is scoped to this Compose project (name: juno). Nothing here
# touches other containers, images or volumes on the machine.

COMPOSE      := docker compose
COMPOSE_DEV  := $(COMPOSE) -f docker-compose.yml -f docker-compose.dev.yml
-include .env
HTTPS_PORT   ?= 8443
PUBLIC_ORIGIN ?= https://localhost:$(HTTPS_PORT)

.DEFAULT_GOAL := all

.PHONY: all up seed down dev dev-down logs ps env config smoke smoke-api smoke-restore backup restore clean re help check-docker fclean prune migrate prisma studio

# Prisma tooling (#159). These targets use the dev `web` container: it has the
# Prisma CLI and bind-mounts apps/web, so a new migration lands in your
# checkout. The evaluation image has no CLI. The binary is called by its path,
# not through npx: npx would download a package it cannot find.
PRISMA_BIN  := /repo/node_modules/.bin/prisma
PRISMA_EXEC := $(COMPOSE_DEV) exec -w /repo/apps/web web $(PRISMA_BIN)
REQUIRE_DEV  = @$(COMPOSE_DEV) ps --status running --services 2>/dev/null | grep -qx web \
	|| { echo "error: the dev stack is not running. Start it with 'make dev'." >&2; exit 1; }

all: up ## Build and start the stack (default)

up: check-docker env ## Build and start in evaluation mode, wait until healthy
	$(COMPOSE) up --build --detach --wait
	@$(MAKE) --no-print-directory seed
	@echo ""
	@echo "JUNO is up: $(PUBLIC_ORIGIN)"
	@echo "Grafana:    $(PUBLIC_ORIGIN)/grafana/ (user $(or $(GRAFANA_ADMIN_USER),admin), password: GRAFANA_ADMIN_PASSWORD in .env)"
	@echo "Status:     $(PUBLIC_ORIGIN)/status (user $(or $(STATUS_PAGE_USER),admin), password: STATUS_PAGE_PASSWORD in .env)"
	@echo "Backups:    ./backups (make backup, make restore; see docs/infra/backup-restore.md)"
	@echo "(self-signed certificate: accept the browser warning once; see docs/infra/README.md)"

# The recipe reads .env itself: on a first `make`, .env does not exist yet when
# make reads this file. The app works without the demo data, so a failure (no
# TMDB token, TMDB down) is only a warning.
seed: ## Create the demo users if none exists (needs SEED_DEMO_DATA=true in .env)
	@if grep -qx 'SEED_DEMO_DATA=true' .env; then \
		$(COMPOSE) run --rm --build seed \
			|| echo "warning: no demo data was created, the app works without it. Fix the error above and run 'make seed'." >&2; \
	fi

down: env ## Stop and remove containers (data is kept)
	$(COMPOSE) down --remove-orphans

dev: check-docker env ## Start with hot reload (bind mounts, next dev, tsx watch)
	$(COMPOSE_DEV) up --build --detach --wait --renew-anon-volumes
	@echo ""
	@echo "JUNO (dev) is up: $(PUBLIC_ORIGIN) - logs: make logs"

dev-down: env ## Stop the dev stack
	$(COMPOSE_DEV) down --remove-orphans

# `name` is read as a shell variable ($$name), not pasted by make ($(name)):
# GNU make exports command-line variables to the recipe, so a value such as
# `x; rm -rf ~` stays data and the check below rejects it.
migrate: env ## Create a migration from schema changes (dev): make migrate name=add_x
	@case "$$name" in ''|*[!a-z0-9_]*) \
		echo "usage: make migrate name=<change>   (a-z, 0-9 and _ only, e.g. add_title_runtime)" >&2; \
		exit 2;; \
	esac
	$(REQUIRE_DEV)
	$(PRISMA_EXEC) migrate dev --name "$$name"

prisma: env ## Run a Prisma command in the dev web container: make prisma args="validate"
	$(REQUIRE_DEV)
	$(PRISMA_EXEC) $(args)

# Studio has no login and full read/write access to the database: it runs only
# while this command runs, and only 127.0.0.1 of your machine can reach it.
# In a VM behind VirtualBox NAT, use an SSH tunnel; never publish it on 0.0.0.0.
# `sh` (not `exec`) stays PID 1, so Ctrl+C stops Studio and removes the container.
studio: env ## Prisma Studio on http://127.0.0.1:5555 (dev only, Ctrl+C to stop)
	$(REQUIRE_DEV)
	$(COMPOSE_DEV) run --rm --no-deps --workdir /repo/apps/web \
		--publish 127.0.0.1:5555:5556 \
		--volume $(CURDIR)/scripts/dev/studio-forward.mjs:/tmp/studio-forward.mjs:ro \
		web sh -c 'node /tmp/studio-forward.mjs & $(PRISMA_BIN) studio --port 5555 --browser none'

logs: env ## Follow logs (one service: make logs s=web)
	$(COMPOSE) logs --follow --tail=100 $(s)

ps: env ## Show services and health
	$(COMPOSE) ps

# Every target that runs `docker compose` depends on `env`: Compose reads the
# whole docker-compose.yml even to stop or list containers, so a variable
# added to .env.example (for example by a pull) must reach .env first, or a
# required `${VAR:?}` stops even `make down`. `env` only appends missing keys.
#
# It also creates ./backups (#61) before any `docker compose` runs: a bind
# mount source that does not exist is created by Docker as root, and the
# backup service (your uid) could not write to it. 700: the dumps are
# secrets. .status (755) holds timestamps only, read by web.
env: ## Create .env from .env.example (never overwrites; generates secrets)
	@sh scripts/gen-env.sh
	@mkdir -p backups/.status && chmod 700 backups && chmod 755 backups/.status

config: check-docker env ## Validate docker-compose files and variables
	$(COMPOSE) config --quiet && $(COMPOSE_DEV) config --quiet && echo "compose config OK"

smoke: ## Run the end-to-end smoke test against the running stack
	@sh scripts/smoke/e2e.sh

smoke-restore: ## Back up, change data, restore and check it (DESTRUCTIVE: restores the newest backup)
	@sh scripts/smoke/backup-restore.sh

backup: env ## Take a backup now (into ./backups; the stack must be running)
	$(COMPOSE) exec -T backup sh /scripts/backup.sh

restore: env ## Restore the newest backup (or one: make restore b=<folder in ./backups>)
	@sh scripts/restore.sh $(b)

smoke-api: ## Run the API acceptance tests against the running stack
		@for t in friends-api messages-api users-api delete-account api-keys-cap avatar public-api public-api-rate-limit better-auth-routes oauth-users password-rate-limit stats-api nginx-rate-limit; do \
		echo "== $$t"; sh scripts/smoke/$$t.sh || exit 1; \
	done

# ./backups is a bind mount, not a volume: it survives `clean` on purpose,
# so the database can be restored after it (disaster recovery drill).
clean: env ## Stop and DELETE this project's volumes (database, certificate, metrics); keeps ./backups
	$(COMPOSE_DEV) down --volumes --remove-orphans

re: clean all ## Full reset: clean, then start again

check-docker:
	@command -v docker >/dev/null 2>&1 || { echo "error: docker is not installed (https://docs.docker.com/engine/install/)"; exit 1; }
	@docker compose version >/dev/null 2>&1 || { echo "error: the Docker Compose v2 plugin is missing ('docker compose', not 'docker-compose')"; exit 1; }

help: ## List the targets
	@grep -h -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-14s %s\n", $$1, $$2}'

fclean: clean ## clean + DELETE this project's images and ./backups (next make rebuilds from scratch)
	$(COMPOSE) --profile seed down --rmi all --remove-orphans
	$(COMPOSE_DEV) down --rmi all --remove-orphans
	rm -rf backups

# Outside the project scope on purpose: Docker cannot prune the build cache
# per project, and ~/.npm is shared by every Node project of this user.
prune: check-docker ## DELETE build cache, dangling images and npm cache of the WHOLE machine
	docker builder prune --all --force
	docker image prune --force
	@if command -v npm >/dev/null 2>&1; then npm cache clean --force; fi
	@docker system df
