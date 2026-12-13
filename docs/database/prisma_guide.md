# Prisma guide: working with the database day to day

How to use the database in JUNO: run Prisma commands, see the tables, apply new migrations and use the client in code. For the concepts (what an ORM, a migration or the client is), read [`setup_prisma_101.md`](setup_prisma_101.md). The design of the tables is in [`er_diagram_mvp.md`](er_diagram_mvp.md).

This is a living document: it describes the project as it is now, and it is updated when the way we work changes.

## 1. Who changes what

| Who | What |
|---|---|
| **Gabriela** (Core Backend) | The only one who edits `apps/web/prisma/schema.prisma` and creates migrations (`CODEOWNERS`) |
| **Everyone** | Uses the tables through the Prisma Client, applies the migrations that arrive with `main`, and asks for schema changes in a task assigned to Gabriela |

## 2. Before you start

- The dev stack must be running: `make dev`.
- **Prisma commands that use the database run inside the `web` container.** Postgres publishes no port (ADR-0003), so from your own terminal Prisma cannot find the machine called `postgres`.

Every command in this guide starts with the same prefix, run from the repository root:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -w /repo/apps/web web npx prisma <command>
```

- `exec web` runs the command in the `web` container, the only one that reaches Postgres.
- `-w /repo/apps/web` runs it in the folder of `prisma.config.ts` and `prisma/`. Without it: *"Could not find Prisma Schema"*.

Shortcut (#159): `make prisma args="<command>"` runs the same thing, for example `make prisma args="migrate status"`. It stops with a clear message if `make dev` is not running.

Or save the prefix as an alias in your shell (`~/.bashrc`), then write `juno-prisma migrate status`:

```bash
alias juno-prisma='docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -w /repo/apps/web web npx prisma'
```

## 3. After a pull: apply the new migrations

When `main` brings new folders in `apps/web/prisma/migrations/`, run `make dev` (or `make`) again. The one-shot `migrate` service (#74) applies the pending migrations with `prisma migrate deploy` before `web` starts. Nothing to run by hand. Check with:

```bash
juno-prisma migrate status    # "Database schema is up to date!"
```

If a migration fails, `web` does not start and `make` says `service "migrate" didn't complete successfully`. The reason is in `make logs s=migrate`.

## 4. See the tables

**Prisma Studio** (#159), with `make dev` running:

```bash
make studio        # open http://127.0.0.1:5555, Ctrl+C to stop
```

- Studio has **no login** and can **edit and delete** any row. That is why it runs only while the command runs, and only `127.0.0.1` of your machine can reach it. Never publish it on `0.0.0.0`.
- In a VM reached from your host browser (VirtualBox NAT), open a tunnel from the host: `ssh -L 5555:127.0.0.1:5555 <user>@<vm>`, then open `http://127.0.0.1:5555` on the host.
- How it works: Studio listens on `127.0.0.1` inside its container, which a published port cannot reach. A small relay (`scripts/dev/studio-forward.mjs`) forwards the container's port 5556 to it, and the host publishes 5556 on `127.0.0.1:5555`.

Or use `psql` in the Postgres container:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Inside `psql`:

| Command | Shows |
|---|---|
| `\dt` | All tables |
| `\d title` | The columns, indexes and foreign keys of one table |
| `\d "user"` | `user` needs quotes: it is a reserved word in SQL |
| `SELECT * FROM tracking;` | The rows of a table |
| `\q` | Quit |

The tables are lowercase with `_` (`title_genre`, `api_key`), as `@@map` sets them. In TypeScript they keep their model names (`prisma.titleGenre`).

## 5. Use the database in code

Always through the singleton, never with `new PrismaClient()`:

```ts
import { prisma } from "@/lib/prisma";

const items = await prisma.tracking.findMany({
  where: { userId, status: "watching" },
  orderBy: { updatedAt: "desc" },
});
```

- Only `web` uses Prisma. `realtime` asks `web` (ADR-0003).
- **User ids are PostgreSQL `uuid`.** In TypeScript they are a `string`. If a route receives a user id from outside (URL or body), validate it with `z.uuid()` before the query: an invalid value is a database error (500), not a 404.
- The list status (`ListStatus`) and the friendship status (`FriendshipStatus`) are database enums: Postgres refuses any other value.
- Rules the database cannot hold live in the services: rating only after watching (#158), the friendship pair order (#146), only friends can chat (#60).

## 6. Change the schema (Gabriela)

1. **Edit** `apps/web/prisma/schema.prisma`, and the ER diagram in the same PR.
2. **Format and validate:**
   ```bash
   juno-prisma format
   juno-prisma validate
   ```
3. **Create and apply the migration**, with a name that says what changes:
   ```bash
   make migrate name=add_catalog_models
   ```
   Same as `juno-prisma migrate dev --name add_catalog_models`; the name accepts only `a-z`, `0-9` and `_`. If Prisma detects drift, it offers to **reset the database**: that deletes your dev data (`make prisma args="db seed"` brings the demo users back, section 7).
4. **Read the generated SQL** in `prisma/migrations/<date>_<name>/migration.sql`. It must contain only what you changed (see section 8).
5. **Check** that the schema and the database match:
   ```bash
   juno-prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
   ```
   Expected: `-- This is an empty migration.`
6. **Commit the schema and its migration together.** The generated client (`src/generated/`) is not in Git.

Conventions of this schema:
- Every foreign key to `User` is `String @db.Uuid`.
- Our tables are lowercase with `_`: `@@map("title_genre")`.
- `onDelete: Cascade` when the row belongs to its parent (a user's lists); `Restrict` when it belongs to someone else (a movie in a list).

**Never edit a migration that is already on `main`.** Other databases have applied it. Change the schema and create a new migration. A migration that only exists on your branch can be deleted and created again (section 7).

## 7. Demo data and starting over

### Add the demo data

Creates TMDB's 19 genres, 33 movies and four users with lists, ratings, friends and messages. It needs `TMDB_READ_ACCESS_TOKEN` in `.env`.

| Mode | How | When the demo users already exist |
|---|---|---|
| `make` | Set `SEED_DEMO_DATA=true` in `.env`; the `seed` service then runs on every `make`, when the stack is healthy | Nothing changes, so what people did with these users is kept. One of the four is enough |
| `make dev` | `juno-prisma db seed` | They are deleted, with everything they did, and created again |

If the seed fails under `make` (no token, TMDB down), `make` prints a warning and still succeeds. Run `make seed` to try again. The data is in `apps/web/prisma/seed-data.ts`.

| User | Log in with | What to show |
|---|---|---|
| Ana | `ana@juno.example` | A list with two pages, an unread message, a friend request to answer |
| Rui | `rui@juno.example` | Friend of Ana and Marta |
| Marta | `marta@juno.example` | Friend of Ana and Rui |
| Leo | `leo@juno.example` | A new user, waiting for Ana's answer |

The password of all four is `DEMO_PASSWORD`, in the same file. It is public, so the seed refuses to run without `SEED_DEMO_DATA=true` (`make dev` sets it).

**To start the demo again under `make`**, for example before a presentation or after a seed that was interrupted:

```bash
docker compose run --rm seed npx prisma db seed
```

Like `juno-prisma db seed`, it deletes the four users and creates them again. Other accounts stay, but they lose their friendships and messages with the demo users.

### Delete everything (development only)

```bash
juno-prisma migrate reset --force
```

Deletes **all** the data and tables, then applies every migration again from the first one. Useful to check that the migrations work from scratch, or after deleting a migration that was never pushed. Never on a database with real data.

The database is then empty: since Prisma 7, `migrate reset` does not run the seed. Run `juno-prisma db seed` after it.

## 8. Common problems

| Message | Cause | Fix |
|---|---|---|
| *Could not find Prisma Schema* | The command ran at the repository root | Add `-w /repo/apps/web` (section 2) |
| *Can't reach database server at `postgres:5432`* | The command ran on your machine, not in the container | Use the prefix of section 2; check `make dev` is running |
| A new migration repeats `ALTER TABLE ... SET DEFAULT` on tables you did not touch | The schema writes a default differently from how Postgres reports it (we hit it with `pg_catalog.gen_random_uuid()`) | Write the default as Postgres reports it (`gen_random_uuid()`); `migrate diff` must be empty |
| *The migration ... was modified after it was applied* | A migration file changed after it ran | If it was never pushed: `migrate reset --force`. If it is on `main`: restore the file and create a new migration |
| Types not found for a new model in the editor | The client was not generated again | `npm run db:generate -w @juno/web` (also run by `dev`, `build` and `typecheck`) |
