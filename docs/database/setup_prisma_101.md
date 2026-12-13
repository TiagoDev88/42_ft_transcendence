# Prisma 101: how JUNO talks to its database

Everything you need to understand before touching `schema.prisma`: what an ORM is, the three pieces of Prisma, migrations, how the connection to Postgres works in our Docker setup, what changed in Prisma 7, how our npm workspaces install it, where the client is generated, and who owns which part.

> **Status:** study and reference document for the ORM module (#12), written while preparing the Prisma setup (#135).
> Facts about Prisma were checked against the [official Prisma 7 documentation](#16-sources) and the npm registry on **2026-11-28**. Facts about JUNO were checked against the repository (`main` at `a4d0c5a`).
> Related documents: day-to-day commands (apply migrations, see the tables, change the schema) are in `docs/database/prisma_guide.md`; the database design is in `docs/database/er_diagram_mvp.md`; the Docker setup in `docs/infra/README.md`; the architecture decisions in `docs/architecture/adr/`.

---

## Contents

1. [What an ORM is, and why we use one](#1-what-an-orm-is-and-why-we-use-one)
2. [The three pieces of Prisma](#2-the-three-pieces-of-prisma)
3. [The `schema.prisma` file](#3-the-schemaprisma-file)
4. [Migrations](#4-migrations)
5. [The connection string (`DATABASE_URL`)](#5-the-connection-string-database_url)
6. [The Prisma CLI](#6-the-prisma-cli)
7. [The Prisma Client](#7-the-prisma-client)
8. [One client for the whole app: the singleton](#8-one-client-for-the-whole-app-the-singleton)
9. [Prisma 7 in JUNO](#9-prisma-7-in-juno)
10. [npm workspaces and dependencies](#10-npm-workspaces-and-dependencies)
11. [Where the client is generated (Docker, dev mode, CI)](#11-where-the-client-is-generated-docker-dev-mode-ci)
12. [`CODEOWNERS`: protecting the schema](#12-codeowners-protecting-the-schema)
13. [Who owns what](#13-who-owns-what)
14. [Open points](#14-open-points)
15. [Check your understanding](#15-check-your-understanding)
16. [Sources](#16-sources)

---

## 1. What an ORM is, and why we use one

### The problem

Without an ORM, the code talks to PostgreSQL in **SQL**, written by hand as text:

```ts
const result = await client.query(
  'SELECT * FROM "Tracking" WHERE "userId" = $1 AND status = $2',
  [userId, "watching"],
);
// result.rows is "any": TypeScript does not know which columns exist
```

This has three problems:

1. A typo in a column name (`statsu`) only shows up **when the query runs**, often in front of a user.
2. TypeScript does not know what comes back, so the rest of the code works blind.
3. The structure of the database lives in two places: in the tables, and scattered through the code. Sooner or later they disagree.

### What an ORM does

An **ORM** (*Object-Relational Mapping*) translates between two worlds:

| Relational world (PostgreSQL) | Code world (TypeScript) |
|---|---|
| Table | Model / type |
| Row | Object |
| Column | Property |
| Foreign key | Relation (`tracking.title`) |

With Prisma, the same query becomes:

```ts
const items = await prisma.tracking.findMany({
  where: { userId, status: "watching" },
});
// items is Tracking[]: the editor autocompletes, the compiler catches mistakes
```

Prisma still writes SQL underneath. The difference is that we write TypeScript, and the types are checked **before** the code runs.

### Why it matters for JUNO

- The subject has a module for it: *"Use an ORM for the database"* (Minor, 1 point, #12).
- Every other module builds on our tables: the Public API, the live feed, search in my lists, the activity dashboard.
- One file (`schema.prisma`) describes the whole database, and every change to it goes through a reviewed, versioned migration.

---

## 2. The three pieces of Prisma

```
           we write it                     Prisma generates it
┌──────────────────────────┐   prisma generate   ┌──────────────────┐
│ schema.prisma            │ ──────────────────▶ │ Prisma Client    │ ← used by the app
│ (the source of truth)    │                     │ (typed code)     │
└──────────────────────────┘                     └──────────────────┘
             │ prisma migrate dev
             ▼
┌───────────────────────────┐   applies   ┌──────────┐
│ migrations/…/migration.sql│ ──────────▶ │ Postgres │
└───────────────────────────┘             └──────────┘
```

| Piece | What it is | When we use it |
|---|---|---|
| **`schema.prisma`** | A file that describes the database: the connection, the generator and the models | Every time the structure changes |
| **Prisma CLI** (`prisma`) | The command-line tool | To generate the client, create migrations, open Prisma Studio |
| **Prisma Client** | A library generated from our schema | In the app's code, at runtime |

**`generate` and `migrate` are different things** (a classic evaluation question):

- `prisma generate` reads the schema and **writes TypeScript code**. It never touches the database.
- `prisma migrate dev` compares the schema with the database, **writes a SQL migration file** and applies it.
- `prisma migrate deploy` **only applies** migrations that already exist. It never creates one.

---

## 3. The `schema.prisma` file

### What it is

`schema.prisma` is **the complete description of our database in a single file**. It is not TypeScript and not SQL: it is Prisma's own small language, made only for this.

The most important idea: the file is **declarative**. We describe **what the database must look like**, not **the steps to get there**.

| Imperative (hand-written SQL) | Declarative (`schema.prisma`) |
|---|---|
| `CREATE TABLE ...`, later `ALTER TABLE ... ADD COLUMN ...` | "The `Genre` table has these columns." |
| We write every step | Prisma works out the steps (the migration) |

It is like giving a GPS the address instead of turn-by-turn directions: in `schema.prisma` we give the address.

It is also the **source of truth**. The ER diagram (`er_diagram_mvp.md`) is the drawing; `schema.prisma` is the version the computer understands and executes. That is why task #141 checks that the two match.

### The four kinds of block

The file is made of blocks written as `keyword name { ... }`:

| Block | Purpose | How many |
|---|---|---|
| `datasource` | **Which** database (PostgreSQL) | 1 |
| `generator` | **Which code** to generate from the schema | 1 in our case |
| `model` | **One table** | One per table (12 in JUNO) |
| `enum` | **A closed list of values** | As many as we need |

#### `datasource`: where the database is

```prisma
datasource db {
  provider = "postgresql"
}
```

- `provider` tells Prisma **which SQL dialect** to write. PostgreSQL's SQL differs from MySQL's or SQLite's.
- The connection URL contains the database password, so it is **never written here**. In Prisma 7 it lives in `prisma.config.ts` and is read from the environment ([section 9](#9-prisma-7-in-juno)).

#### `generator`: which code to produce

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}
```

It tells `prisma generate`: "from the models, generate the Prisma Client into this folder". This is the bridge to [section 7](#7-the-prisma-client).

### The `model`: the heart of the file

Take one of our tables, `Genre`:

```prisma
model Genre {
  id     Int    @id @default(autoincrement())
  tmdbId Int    @unique
  name   String
}
```

Each line is a **field**, with up to three parts:

```
tmdbId    Int       @unique
└─name─┘  └─type─┘  └─attributes─┘
```

#### Part 1: the name

It is the column name. The team chose **camelCase** for tables and columns (decision 2 in the ER diagram), the convention used by Prisma and Better Auth. So the name in Prisma is the name in Postgres: no translation layer (`@map`).

#### Part 2: the type

| Prisma | PostgreSQL | In JUNO |
|---|---|---|
| `Int` | `integer` | `id` of our own tables, `tmdbId`, `runtimeMinutes`, rating `value` (1 to 5) |
| `String` | `text` | `name`, `email`, Better Auth's text ids |
| `Boolean` | `boolean` | `emailVerified` |
| `DateTime` | `timestamp` | `createdAt`, `watchedAt` |

A type can carry a **modifier**:

- **`?`** means **optional** (the column accepts `NULL`). Without `?`, the column is `NOT NULL`.
- **`[]`** means **a list**. It is used on the "many" side of a relation (see below).

```prisma
posterPath     String?   // a movie may have no poster (TMDB PoC: 3 of the 10 newest movies)
runtimeMinutes Int?      // TMDB sends 0 when it does not know; we store null
```

#### Part 3: the attributes (the rules)

Attributes start with `@` and add rules to **one field**:

| Attribute | Meaning | In JUNO |
|---|---|---|
| `@id` | Primary key | `id` |
| `@default(...)` | Automatic value | `@default(autoincrement())` gives 1, 2, 3…; `@default(now())` gives the current date |
| `@unique` | Cannot repeat | `tmdbId`, `email`, `username`, `keyHash` |
| `@updatedAt` | Prisma updates it on every change | `Tracking.updatedAt` |

Attributes with **`@@`** (two at-signs) apply to the **whole model**, because they involve several columns. They go at the end of the block:

| Attribute | Meaning | In JUNO |
|---|---|---|
| `@@unique([a, b])` | The **pair** cannot repeat | `Tracking`: `@@unique([userId, titleId])` |
| `@@id([a, b])` | Composite primary key | `TitleGenre`: `@@id([titleId, genreId])` |
| `@@index([a])` | An index, for faster searches | If a query needs it |

These are exactly the "UK with titleId" and "composite PK" of our ER diagram, written as code.

### Relations: the part that confuses everyone

Here is `Tracking`, with its two foreign keys:

```prisma
model Tracking {
  id        Int       @id @default(autoincrement())
  status    String
  watchedAt DateTime?
  updatedAt DateTime  @updatedAt

  userId    String                                                                       // real column (FK)
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)  // virtual

  titleId   Int                                                                          // real column (FK)
  title     Title     @relation(fields: [titleId], references: [id])                    // virtual

  @@unique([userId, titleId])
}
```

A relation uses **two kinds of field**, and telling them apart is the key:

| Field | Exists in Postgres? | Purpose |
|---|---|---|
| `userId String` | ✅ **Yes**: it is the FK column | Stores the user's id |
| `user User` | ❌ **No**: it is a **relation field**, it exists only in Prisma | Lets the code navigate: `tracking.user.username` |

`@relation(fields: [userId], references: [id])` reads as **"the field `user` links my column `userId` to the `id` of the `User` table"**. It is the arrow of the ER diagram, written as code.

**The other side of the relation.** Prisma requires the relation on **both** models:

```prisma
model User {
  id        String     @id
  // ...
  trackings Tracking[] // virtual: "this user's tracking rows"
}
```

`Tracking[]` (with `[]`, the list) is **not a column either**. It is the "one-to-many" side (`||..o{` in the Mermaid diagram): one `User` has zero or many `Tracking` rows.

**Rule of thumb:** the table on the "many" side stores the FK (`userId`); the "one" side only has the virtual list. It is the same crow's-foot rule as in the ER diagram.

When a table has **two** relations to the same table (for example `Friendship.requesterId` and `Friendship.addresseeId`, both to `User`), Prisma cannot guess which list matches which FK, so each relation gets a **name**. We will meet this in #139.

### `onDelete`: what happens to the child when the parent is deleted

These are the rules written in the ER diagram, sections "Deleting a user" and "Deleting a movie":

| Value | Effect | In JUNO |
|---|---|---|
| `Cascade` | Deleting the parent **deletes the children** | `User` → `Tracking`, `TitleRating`, `ApiKey`, `Session`, `Account`… |
| `Restrict` | The database **refuses** to delete a parent that still has children | `Title` → `Tracking` and `TitleRating` (protects users' lists) |

The rule behind both: `Cascade` when the child belongs to the parent and means nothing without it; `Restrict` when the child belongs to someone else.

### From the schema to SQL

For this model:

```prisma
model Genre {
  id     Int    @id @default(autoincrement())
  tmdbId Int    @unique
  name   String
}
```

`prisma migrate dev` writes a migration file with, approximately:

```sql
CREATE TABLE "Genre" (
    "id"     SERIAL  NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "name"   TEXT    NOT NULL,
    CONSTRAINT "Genre_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Genre_tmdbId_key" ON "Genre"("tmdbId");
```

Line by line: `@default(autoincrement())` became `SERIAL`; the missing `?` became `NOT NULL`; `@unique` became a `UNIQUE INDEX`. **The schema is the address; the SQL is the route.**

---

## 4. Migrations

### What a migration is

A **migration** is not "the schema translated into SQL" once. It is **the difference** between how the database is now and how the schema says it must be, written as SQL.

Think of a series of snapshots:

```
Day 1: we write the Genre model
       prisma migrate dev  →  migrations/20261124_add_genre/migration.sql
                              CREATE TABLE "Genre" (...)

Day 5: we add a "slug" field to Genre
       prisma migrate dev  →  migrations/20261128_add_genre_slug/migration.sql
                              ALTER TABLE "Genre" ADD COLUMN "slug" TEXT;
```

- The **schema** always shows only the **current** snapshot ("Genre has `id`, `tmdbId`, `name` and `slug`").
- The **`migrations/`** folder keeps the **history** of every change, in order. Each one is a SQL file, with the date in its name.

### Why we keep the history

Each teammate's database, the CI database and the evaluation database can be at different points. Prisma records **inside the database** which migrations were already applied, and applies only the missing ones. This is what "versioned migrations" means in the ORM module, and it is why each model PR (#136 to #139) carries its own migration.

### `migrate dev` and `migrate deploy`

| Command | What it does | Who | When |
|---|---|---|---|
| `prisma migrate dev` | **Creates** a new migration (writes the SQL) and applies it | The schema owner, on a development machine | Every time the schema changes |
| `prisma migrate deploy` | **Only applies** migrations that already exist. Never creates or deletes anything | **Automatic**, in the `migrate` container (#74) | Every time someone runs `make` |

The full flow:

```
SCHEMA OWNER (development machine)               INFRA (#74, automatic)
1. edit schema.prisma
2. prisma migrate dev  → writes migration.sql
3. commit + PR with schema and migration ──────▶  4. every "make" runs
                                                     prisma migrate deploy
                                                     → applies what is missing
```

`migrate dev` is a development command: it can ask to reset the database. That is why it never runs inside the evaluation containers.

### Migrations are a queue: one schema change at a time

Migrations are ordered by the timestamp in their folder name. Imagine:

```
Monday:    on the #136 branch we create   20261125_add_auth_models
Tuesday:   on the #137 branch we create   20261126_add_catalog_models
Wednesday: #137 is merged first (faster reviewer)
Thursday:  #136 is merged; its migration is OLDER than one already applied
```

Prisma does not like migrations that arrive "out of order". In development, `migrate dev` may ask to drop the database and start over. It can be fixed, but it wastes an afternoon.

**Our rule:** one schema task at a time. Branch from an up-to-date `main`, create the migration, PR, review, merge, and only then start the next one.

---

## 5. The connection string (`DATABASE_URL`)

### What it is

A **connection string** is the "address" of the database, written in the same format as a web URL:

```
postgresql://juno:a1b2c3...@postgres:5432/juno
└────┬───┘   └┬─┘ └──┬───┘  └──┬───┘ └┬─┘ └┬─┘
 protocol   user  password   host   port  database name
```

| Part | Value | Where it comes from |
|---|---|---|
| protocol | `postgresql` | It is a Postgres database |
| user | `juno` | `POSTGRES_USER` in `.env` |
| password | `a1b2c3...` | `POSTGRES_PASSWORD`, generated by `make env` |
| host | `postgres` | The **container name**. Inside the Docker network, containers find each other by name |
| port | `5432` | Postgres's default port |
| database name | `juno` | `POSTGRES_DB` |

### Who builds it

Nobody writes it by hand. `docker-compose.yml` builds it from the `.env` values and gives it **only to the `web` container** (ADR-0005, least privilege):

```yaml
web:
  environment:
    DATABASE_URL: postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}
```

The `web` container starts with the variable already set, and Prisma reads it from the environment. **The password is never written in the code.**

### Why the database is only reachable from inside Docker

Postgres publishes **no port** to the host: it lives on the internal `backend` network, with no route to the outside (ADR-0003, ADR-0004). Only `web` talks to it. This is a security measure, and it has one practical consequence: **Prisma commands that talk to the database (`migrate dev`, `migrate status`, `studio`) run inside the `web` container**, where the host `postgres` exists:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -w /repo/apps/web web npx prisma migrate dev --name add_genre
```

`-w /repo/apps/web` runs the command in the folder of `prisma.config.ts` and `prisma/`. Without it, the command runs at the repository root and fails with *"Could not find Prisma Schema"*.

Run from the host, the same command fails: the host does not know any machine called `postgres`. A shorter `make` target is being discussed with the Infra owner ([section 14](#14-open-points)).

---

## 6. The Prisma CLI

### What it is

**CLI** means *Command-Line Interface*: a program used by **typing commands in the terminal**, like `git` or `gh`. Prisma's CLI is called `prisma`, and it is the tool we use to **work on the schema and the database**.

It is **not** part of the running app. We use the CLI **while developing**; while the app runs, the Prisma Client does the work ([section 7](#7-the-prisma-client)).

| | Prisma CLI (`prisma`) | Prisma Client |
|---|---|---|
| Used by | Us, in the terminal | The app's code |
| When | While developing, and during the build | Every time the app runs |
| Dependency type | `devDependency` | `dependency` |

### How to run it

The CLI is installed **inside the project** (in `node_modules`), not system-wide. It runs with **`npx`**, which means *"find this program in the project's `node_modules` and run it"*:

```bash
npx prisma <command>
```

So every teammate uses **the same version**, the one pinned in `package.json`.

### The commands, grouped by the question that matters: does it touch the database?

**Does not touch the database** (reads or writes files only):

| Command | What it does | When |
|---|---|---|
| `prisma format` | Formats `schema.prisma` (alignment, indentation) | Before every commit |
| `prisma validate` | Checks that the schema is well written | When something does not work |
| `prisma generate` | Reads the schema and **generates the Prisma Client** | After every schema change, and in every build |

**Touches the database:**

| Command | What it does | Who and when |
|---|---|---|
| `prisma migrate dev --name <name>` | Compares the schema with the database, **writes a new migration** and applies it | The schema owner, after every schema change |
| `prisma migrate deploy` | **Only applies** pending migrations | Automatic, in the `migrate` container (#74) |
| `prisma migrate status` | Shows which migrations are applied and which are pending | When in doubt |
| `prisma migrate reset` | ⚠️ **Drops the whole database** and reapplies every migration | Development only, to start from zero |
| `prisma studio` | Opens a web UI to **see and edit data** | To check that data was saved |
| `prisma db seed` | Runs the sample-data script | From #140 |

> **Prisma 7 change:** `migrate dev` **no longer runs `generate`**, and `migrate reset` **no longer runs the seed**. Both must be run explicitly. Many tutorials still show the old behavior.

### A command we never use: `prisma db push`

It applies the schema to the database **without creating a migration**. It is fast for experiments, but it leaves no history. The ORM module asks for versioned migrations, and #74 says explicitly: *"Never `prisma db push` inside containers"*.

### Naming migrations

`migrate dev` asks for a name that describes the change, like a commit message:

```bash
npx prisma migrate dev --name add_catalog_models
```

It creates:

```
apps/web/prisma/migrations/
└── 20261125143000_add_catalog_models/
    └── migration.sql
```

The date and time at the start guarantee the **order**; the name says **what**. The module's demo is exactly this: change the schema, run this command, show the SQL file it created.

### Our workflow for every schema task (#136 to #139)

```
1. edit schema.prisma
2. npx prisma format                            → tidy
3. npx prisma migrate dev --name <change>       → create and apply the migration (inside the web container)
4. npx prisma generate                          → update the client (not automatic in Prisma 7)
5. npx prisma studio                            → check the tables
6. git add apps/web/prisma && git commit        → schema and migration in the same commit
```

---

## 7. The Prisma Client

### What it is

A **library generated to fit our schema**. `prisma generate` reads our models and writes TypeScript with:

- **a type** per model (`Genre`, `Tracking`…), with exactly our columns;
- **an object** per model (`prisma.genre`, `prisma.tracking`…), with methods to read and write.

That is why it is "generated": it is not the same in every project. Our client knows that `Tracking` has `status` and `watchedAt`; another project's client does not.

```
schema.prisma                          generated code (src/generated/prisma/)
model Genre {          generate        type Genre = { id: number; tmdbId: number; name: string }
  id     Int    ...   ──────────▶      prisma.genre.findMany(...)
  tmdbId Int    ...                    prisma.genre.create(...)
  name   String                        ...
}
```

### The main methods

Every model has the same methods:

| Method | Does | SQL equivalent | In JUNO |
|---|---|---|---|
| `findMany` | Reads several rows | `SELECT ... WHERE ...` | "my lists" |
| `findUnique` | Reads **one** row by an `@id` or `@unique` field | `SELECT ... WHERE "tmdbId" = ...` | Is movie 27205 already stored? |
| `create` | Inserts | `INSERT` | Create an API key |
| `update` | Changes | `UPDATE` | Move a movie to another list |
| `delete` | Deletes | `DELETE` | Revoke an API key |
| `upsert` | Updates if it exists, creates otherwise | `INSERT ... ON CONFLICT ...` | **Copy a TMDB movie into `Title`** the first time a user touches it |
| `count` | Counts | `SELECT COUNT(*)` | Total pages of my lists |

### How a query is written

A method receives an object with options. The most common:

```ts
const items = await prisma.tracking.findMany({
  where:   { userId, status: "watching" },   // filter     → WHERE
  include: { title: true },                  // join       → JOIN with Title
  orderBy: { updatedAt: "desc" },            // sort       → ORDER BY
  skip: 20, take: 20,                        // paginate   → OFFSET 20 LIMIT 20
});
// items[0].title.name  ← TypeScript knows it exists, because of the include
```

This one query is the whole Advanced search module (#13) applied to "my lists": filters, sorting and pagination. And `include: { title: true }` only works because of the **virtual relation field** from [section 3](#relations-the-part-that-confuses-everyone) (`title Title @relation(...)`). That is what it is for.

Three details:

- **Always `await`:** each call goes to the database over the network, so it is asynchronous. Same idea as the calls to TMDB.
- **Typos are caught before running:** `where: { statsu: ... }` is underlined in the editor.
- **Database errors still exist:** creating a second `Tracking` row for the same `(userId, titleId)` makes Postgres refuse it (because of `@@unique`), and Prisma throws an error with code **`P2002`**. Our services translate it into a clear answer for the user.

### What happens underneath

```
our code                     Prisma Client                driver adapter (pg)        Postgres
prisma.tracking.findMany ─▶  translates to SQL ─────────▶ sends it on a connection ─▶ runs it
        ◀──────────────────  turns rows into objects ◀─────────────────────────────── returns rows
```

The client does not keep **one** connection but a **pool**: a small set of open connections, reused between requests. Opening a connection to Postgres is slow (authentication, memory on the server); reusing them makes each query fast.

In Prisma 7, the part that "speaks to Postgres" is the **driver adapter** `@prisma/adapter-pg`, built on the `pg` library ([section 9](#9-prisma-7-in-juno)).

---

## 8. One client for the whole app: the singleton

### The problem: one more client is one more pool

Each `new PrismaClient()` creates **its own pool**. Postgres accepts a limited number of connections (about 100 by default). Two situations cause trouble:

**1. Creating the client in several files:**

```ts
// services/tracking.ts
const prisma = new PrismaClient();   // pool 1
// services/ratings.ts
const prisma = new PrismaClient();   // pool 2
// services/catalog.ts
const prisma = new PrismaClient();   // pool 3
```

**2. Hot reload in `make dev`:** every time we save a file, Next.js reloads the modules, and `new PrismaClient()` runs again. **The old pools are not closed.** After a few dozen saves, Postgres answers `too many connections` and the app stops working, with no obvious reason.

### The solution: a singleton

A **singleton** is a programming pattern: *"there is only one instance of this object in the whole application"*. In JUNO it is a single file, imported by everyone:

```ts
// apps/web/src/lib/prisma.ts
import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// globalThis survives hot reload: modules are reloaded, the global object is not.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
```

Line by line:

| Line | What it does |
|---|---|
| `import "server-only"` | If any browser file (`"use client"`) imports this one, **the build fails**. The database connection can never reach the browser. Same technique as `apps/web/src/lib/health.ts` |
| `new PrismaPg({ connectionString })` | The driver adapter required by Prisma 7, built from `DATABASE_URL` |
| `globalThis` | A global Node.js object that is **not recreated** on hot reload: the "drawer" where the client is kept between reloads |
| `globalForPrisma.prisma ?? createClient()` | "If a client is already in the drawer, use it; otherwise (`??`) create one." The first run creates it; later reloads reuse it |
| `if (... !== "production")` | Only stores it in the drawer in development. In production there is no hot reload: the file runs once, so the client is naturally unique |

Everywhere else:

```ts
// services/tracking.ts
import { prisma } from "@/lib/prisma";   // always from here, never "new PrismaClient()"
```

This includes **Better Auth**: its Prisma adapter must receive this same client, not create its own.

### Where the client can be used in Next.js

Only **on the server**:

| Place | Allowed? |
|---|---|
| Route handlers (`app/api/.../route.ts`) | ✅ |
| Server Actions | ✅ |
| Server Components (the default in the App Router) | ✅ |
| Services (`src/services/...`) | ✅ Where almost every query lives |
| Components with `"use client"` | ❌ Blocked by `server-only` |

And, by ADR-0003, **only in the `web` service**. The `realtime` service never imports Prisma: it asks `web` through `GET /internal/session` and receives events through `POST /internal/events`.

---

## 9. Prisma 7 in JUNO

### The version trap

Checked on npm on 2026-11-28:

| Package | `latest` points to | Stable |
|---|---|---|
| `prisma` (the CLI) | **`8.0.0-rc.36`**, a *release candidate* published on 2026-11-26 | `7.10.1` |
| `@prisma/client` | `7.10.1` | `7.10.1` |
| `@prisma/adapter-pg` | `7.10.1` | `7.10.1` |

A **release candidate (RC)** is a test version before the final release. A plain `npm install prisma` would install the version 8 CLI next to the version 7 client. Prisma's pieces **must share the same version**, and this mix gives confusing errors.

**Rule:** every Prisma package is installed with an explicit, exact version (`7.10.1`) and pinned in `package.json`, as ADR-0002 asks for every dependency. Upgrades are deliberate, in their own PR.

### What changed from Prisma 6 to 7

Most tutorials online still show Prisma 5 or 6. These are the changes that affect us:

| Before (Prisma 6, older tutorials) | Now (Prisma 7) | Why it matters |
|---|---|---|
| Database URL in `schema.prisma` (`url = env("DATABASE_URL")`) | The URL moves to **`prisma.config.ts`**; the schema's `datasource` keeps only the `provider` | A tutorial with `url` in the schema is outdated |
| `provider = "prisma-client-js"`, generated inside `node_modules` | `provider = "prisma-client"`, with a **required `output`** folder | The client is imported from the generated path (`@/generated/prisma/client`), not from `@prisma/client` |
| The client came with its own database engine | **A driver adapter is required**: `@prisma/adapter-pg`, built on `pg` | One more package; the client receives the adapter when created |
| `migrate dev` ran `generate` and the seed | **It runs neither** | One more step in our workflow |
| Prisma loaded `.env` by itself | **It does not** | See the adaptations below |

Minimum versions: Node 20.19 and TypeScript 5.4.

### Our files

**`apps/web/prisma/schema.prisma`**

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"   // → apps/web/src/generated/prisma
}

datasource db {
  provider = "postgresql"                // no url: it comes from prisma.config.ts
}
```

**`apps/web/prisma.config.ts`** (next to the `web` workspace's `package.json`)

```ts
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
```

**`apps/web/src/lib/prisma.ts`**: the singleton of [section 8](#8-one-client-for-the-whole-app-the-singleton).

### Two deliberate differences from the official docs

The docs are written for a simple project with a `.env` next to the code. JUNO is different, and knowing why is part of understanding the project.

**1. We do not use `dotenv`.** The docs add `import "dotenv/config"` to load `.env`. In JUNO:

- `.env` lives at the **repository root** and is **not mounted** into the containers. This is deliberate: secrets stay out of reach of dependencies (ADR-0005);
- `DATABASE_URL` reaches the `web` container as an **environment variable**, set by `docker-compose.yml`.

`dotenv` would find no file. It would be one more dependency doing nothing.

**2. `process.env.DATABASE_URL ?? ""` instead of `env("DATABASE_URL")`.** The docs warn that `env()` **throws an error when the variable is missing**, and that **every** CLI command loads the config, `generate` included. In the Docker `build` stage and in CI, `prisma generate` runs **without** `DATABASE_URL` (secrets only enter when a container starts). With `env()`, the build would fail. `?? ""` means "if there is no URL, use an empty string": `generate` does not need a URL, so it works. `migrate dev` and `migrate deploy` run in containers where the variable exists.

### What JUNO already has

| Prisma 7 requirement | In JUNO |
|---|---|
| Node ≥ 20.19 | Node 26 (`.nvmrc`, images, CI) ✅ |
| TypeScript ≥ 5.4 | `^5` ✅ |
| Modern module resolution | `"module": "esnext"`, `"moduleResolution": "bundler"` in `apps/web/tsconfig.json` ✅ |
| The `pg` package | Already installed for the health check ✅ |
| The `@/` alias for `src/` | Already in `tsconfig.json` ✅ |
| Generated code kept out of Git | `**/generated/` already in `.gitignore` ✅ |

### Database access outside Prisma: one justified exception

The ORM module asks for no database access outside Prisma. `apps/web/src/lib/health.ts` uses `pg` directly on purpose: the readiness check (`/api/health/ready`) must work even while the schema changes or a migration fails. It only runs `SELECT 1`, never touches our tables, and is documented as an exception in #12.

---

## 10. npm workspaces and dependencies

### A monorepo with workspaces

JUNO is a **monorepo**: one Git repository with several applications inside (ADR-0001). npm manages them with **workspaces**, declared in the root `package.json`:

```json
"workspaces": ["packages/*", "apps/*"]
```

```
42_ft_transcendence/
├── package.json                  ← root: lists the workspaces, shared scripts
├── package-lock.json             ← ONE lockfile for the whole monorepo
├── apps/web/package.json         ← @juno/web: Next.js (and Prisma)
├── apps/realtime/package.json    ← @juno/realtime: Socket.io
└── packages/shared/package.json  ← @juno/shared: cross-service contracts
```

Each workspace has a **name** (`@juno/web`), used to select it in commands.

### `package.json` and `package-lock.json`

| | `package.json` | `package-lock.json` |
|---|---|---|
| Written by | Us (or `npm install`) | npm only, **never by hand** |
| Says | "I need package X, this version or range" | "I installed exactly these versions, and their dependencies" |
| Example | `"next": "16.4.6"` | Hundreds of packages, with versions and checksums |
| In Git? | Yes | **Yes** |

The lockfile guarantees that **every teammate, CI and Docker install exactly the same thing**. The Dockerfile uses `npm ci`, which installs **only** what is in the lockfile and fails if it does not match the `package.json` files. So a PR that adds a dependency always contains **both files**.

### `dependencies` and `devDependencies`

| Type | Meaning | In the production image? |
|---|---|---|
| `dependencies` | The app **needs it to run** | Yes |
| `devDependencies` | Only needed **to develop or build** (compile, test, generate) | No |

It matters because the Dockerfile's `runner` stage copies only Next.js's **standalone output**, which contains only what the running app imports.

| Package | Type | Why |
|---|---|---|
| `prisma` (the CLI) | `devDependency` | Used in the terminal and during the build; never imported by the app |
| `@prisma/client` | `dependency` | The generated code uses it at runtime |
| `@prisma/adapter-pg` | `dependency` | Imported by the singleton at runtime |
| `pg`, `@types/pg` | already installed | Added by the infrastructure PR |

**Consequence for #74:** the `migrate` container needs the CLI to run `prisma migrate deploy`. Being a `devDependency`, it is **not in the `runner` image**. #74 already says so: *"Prisma CLI available in the migrate image (a Next.js standalone build does not include it)"*.

### Installing into one workspace

`-w` selects the workspace; `-E` saves the exact version (no `^`); `-D` saves it as a `devDependency`:

```bash
npm install -E -D prisma@7.10.1 -w @juno/web
npm install -E @prisma/client@7.10.1 @prisma/adapter-pg@7.10.1 -w @juno/web
```

| Part | Meaning |
|---|---|
| `-w @juno/web` | Writes to `apps/web/package.json`, not the root |
| `-D` | As a `devDependency` |
| `-E` | `"7.10.1"` instead of `"^7.10.1"`. With `^`, npm could later accept 7.11 for one package and not for another |
| `@7.10.1` | Avoids the version 8 release candidate |

### Where to run `npm install`: on the host, not in a container

This is the opposite of `migrate dev`, and the reason is what each command needs:

- `migrate dev` must **talk to Postgres**, which only exists inside the Docker network → it runs **in the container**;
- `npm install` must **write the root `package-lock.json`**, which is **not mounted** in the dev container (only `apps/web` and `packages/shared` are) → it runs **on the host**. Inside the container, the change would be lost.

After the install, the next `make dev` rebuilds the image from the new lockfile, and the container has Prisma.

### The host needs Node 26

`.nvmrc` and the root `package.json` (`"node": ">=26"`) ask for **Node 26**, as CI and Docker use. With another major version, `npm install` warns and may produce lockfile differences. With `nvm`, which reads `.nvmrc`:

```bash
nvm install      # installs the version in .nvmrc
nvm use          # uses it in this terminal
node --version   # v26.x
```

---

## 11. Where the client is generated (Docker, dev mode, CI)

### The problem in one sentence

The code imports `@/generated/prisma/client`. That folder is **not in Git**, so **every place that compiles the code must generate it first**, or the build fails with *"Cannot find module"*.

Why keep it out of Git: it is **derived** from the schema (storing it would keep the same information in two places that can disagree), and it changes on every `generate` (it would fill every PR with noise).

### The four places that compile JUNO's code

| # | Place | When | What it already runs |
|---|---|---|---|
| 1 | **Docker build** (`make`) | The evaluation image | `npm run build -w @juno/web` in the `build` stage |
| 2 | **Dev container** (`make dev`) | Every time dev mode starts | `npm run dev -w @juno/web` |
| 3 | **CI typecheck** | On every PR | `npm run typecheck` (`tsc` needs the client's types) |
| 4 | **CI build** | On every PR | `npm run build` |

### The multi-stage Dockerfile

`apps/web/Dockerfile` is **multi-stage**: several stages (`FROM ... AS name`), each starting from a previous one; only the last one becomes the final image.

```
base ──▶ deps ──▶ dev          (make dev: no code copied, the folder is mounted)
           │
           └──▶ build ──▶ runner   (make: the final image, only Next.js's output)
                 ↑
                 marker: "prisma generate goes here, before next build"
```

- **`deps`:** `npm ci` installs everything, including the `prisma` CLI (a `devDependency`).
- **`build`:** copies the code, generates and compiles. **The only stage with both the CLI and the code.**
- **`runner`:** copies only the compiled standalone output. The generated client is already **inside** the compiled code; the CLI is not needed.

`prisma generate` in the `build` stage **does not need the database**, which is why `prisma.config.ts` uses `process.env.DATABASE_URL ?? ""` ([section 9](#two-deliberate-differences-from-the-official-docs)).

### Two ways to cover the four places

**Option A: add the command in each place.** One line in the Dockerfile (the marker), another in the dev container command (compose), two new CI steps. Four changes in three infrastructure files, and any new place must remember it.

**Option B: run `generate` inside the `web` workspace's npm scripts.**

```json
"scripts": {
  "dev":       "prisma generate && next dev",
  "build":     "prisma generate && next build",
  "typecheck": "prisma generate && next typegen && tsc --noEmit"
}
```

`&&` means "run the first command and, if it succeeds, the second". The four places already call these scripts, so **one change covers all of them**. The Dockerfile marker becomes a comment explaining that `build` already generates. The cost is a few seconds of `generate` per build.

**Our proposal is option B** (one place, nothing to forget). It changes how the Infra owner planned the Dockerfile, so it is confirmed with him in #135 before merging.

### Two checks in practice

1. **ESLint:** the generated folder sits in `apps/web/src/`, where lint runs. If lint complains about generated code, `src/generated/**` goes into the ignores of `apps/web/eslint.config.mjs`.
2. **A clean clone:** the subject requires the project to start with one command. The final check of #135 is to delete `src/generated/`, run `make dev`, and confirm the app starts. CI's "Docker dev mode" job runs this on every PR.

---

## 12. `CODEOWNERS`: protecting the schema

### The problem

The ORM module's internal criteria say: *"A single schema owner; changes from others go through PRs"*. Without tooling, it is only a written rule: if someone changes `schema.prisma` and another teammate approves, the schema owner is never told.

`CODEOWNERS` is a file that tells GitHub **who owns which files**. When a PR changes them, GitHub **automatically requests the owner's review**.

### Where it lives and how it is written

GitHub looks for it in `.github/`, the repository root, or `docs/`, in that order, and uses the first one found. In JUNO it goes in `.github/CODEOWNERS`, next to the CI workflows.

Each line is a **pattern** (with `.gitignore`-like syntax) followed by one or more owners:

```
# Database schema and migrations (ORM module, #12)
/apps/web/prisma/    @gongabriela
```

| Rule | Meaning |
|---|---|
| A leading `/` anchors the pattern to the **repository root** | `/apps/web/prisma/` is this folder only, not a `prisma/` folder anywhere else |
| **The last matching line wins** | A general line (`*`) placed after a specific one overrides it. Specific lines go at the end |
| Several owners go **on the same line** | If split into two lines, only the last one counts |

An owner needs **write permission** on the repository. An unknown user or one without permission makes the line be ignored (GitHub shows the error on the file).

### Requesting a review is not the same as requiring it

| | What happens | Where it is configured |
|---|---|---|
| **Request** (default) | GitHub **asks the owner to review** | The file only |
| **Require** | The PR **cannot be merged** without an owner's approval | A ruleset option: *"Require review from Code Owners"* |

In JUNO the `main` ruleset requires 1 approval, but "Require review from Code Owners" is **off**. So `CODEOWNERS` **requests** the schema owner's review but does not **block** a merge. Turning it on affects every owner of every file, so it is a team decision ([section 14](#14-open-points)).

### Useful details

- **The `CODEOWNERS` on `main` (the PR's base branch) is the one that counts**, not the one in the PR's branch. It only starts working after the PR that creates it is merged.
- **Protect the file itself** with a line such as `/.github/ @ghenriqub`. Otherwise anyone could edit it to remove their own review requirement.
- **Draft PRs** do not request code owners automatically; the request happens when the PR is marked ready for review.

---

## 13. Who owns what

| Work | Owner | Why |
|---|---|---|
| Installing Prisma in `apps/web` (`package.json`, `package-lock.json`) | Core Backend (Gabriela), #135 | An app dependency, like Next.js or Zod. Installing libraries is not DevOps |
| `schema.prisma`, `prisma.config.ts`, `src/lib/prisma.ts`, migrations | Core Backend (Gabriela) | The ORM module |
| `prisma generate` in the build | Gabriela writes it, Gabriel reviews | The Dockerfile is Infra's; the marker was left for the ORM module |
| `.github/CODEOWNERS` | Gabriela creates the schema line; Gabriel extends it | ADR-0005 plans `CODEOWNERS` for Infra files too |
| The `migrate` service running `migrate deploy` before `web` | Infra (Gabriel), #74 | Container orchestration |
| A Makefile target for migrations | Infra (Gabriel), on request | The Makefile is Infra's |
| Better Auth models in the schema | Gabriela, agreed with Tiago in #37 | Better Auth's CLI can generate them from Tiago's config |
| Database access from `realtime` | Nobody: it never happens | ADR-0003 |

The practical rule: **what lives in `apps/web/` and makes Prisma work belongs to the ORM module; what decides how and when containers start (compose, Makefile) belongs to Infra; the Dockerfile is the border: the ORM module writes the line, Infra reviews it.**

---

## 14. Open points

Asked in #135 (and #37 for the Better Auth models). This section is updated when they are answered.

| Topic | Proposal | With |
|---|---|---|
| Where `prisma generate` runs | Option B: inside the `dev`, `build`, `typecheck` scripts | Gabriel |
| `CODEOWNERS` | **Done:** schema line in #135; Infra lines in #159 | Gabriel |
| Makefile shortcut for migrations | **Done (#159):** `make migrate name=<change>`, plus `make prisma args="..."` | Gabriel |
| Prisma Studio in dev mode | **Done (#159):** `make studio`, on `127.0.0.1:5555` only while it runs; no permanent port ([guide](prisma_guide.md#4-see-the-tables)) | Gabriel |
| What the `migrate` service needs (#74) | The CLI, `prisma.config.ts`, the schema, the migrations, `DATABASE_URL` | Gabriel |
| ESLint and generated code | **Done:** `src/generated/**` is ignored in `eslint.config.mjs` | Gabriel |
| Better Auth uses the singleton | Its Prisma adapter receives `prisma` from `@/lib/prisma` | Tiago |
| Better Auth and Prisma 7.10.1 | Confirm compatibility with the new generator and custom output | Tiago |
| "Require review from Code Owners" | Team decision; enabled by a repository admin | Team |
| How the Better Auth models enter the schema | Written by hand from the ER diagram, checked with Better Auth's CLI | Tiago (#37) |
| Development environment | A Debian VM with rootful Docker (Infra's `setup-debian.sh`); needed from #136 | Gabriel |

---

## 15. Check your understanding

Try to answer before opening the answers.

**`schema.prisma`**

1. In the `Tracking` model, how many real columns exist in Postgres? Which fields do not become columns?
2. How do we write that `Title.releaseDate` may be empty? Why must it be possible in JUNO?
3. What is the difference between `@unique` and `@@unique`? Give a JUNO example of each.
4. What happens to a user's `Tracking` rows when the user is deleted? And when someone tries to delete a `Title` that is in a list? Which attribute decides each case?

<details>
<summary>Answers</summary>

1. Six: `id`, `status`, `watchedAt`, `updatedAt`, `userId`, `titleId`. The relation fields `user` and `title` exist only in Prisma.
2. `releaseDate DateTime?`. TMDB can return an empty release date for announced movies (`""`), which we store as `null`.
3. `@unique` applies to one column (`Genre.tmdbId`); `@@unique` to a combination of columns (`@@unique([userId, titleId])` in `Tracking`).
4. They are deleted (`onDelete: Cascade` on `Tracking.user`). The database refuses to delete the movie (`Restrict`, Prisma's default for a required relation, on `Tracking.title`).

</details>

**Migrations and the CLI**

5. What is the difference between `prisma generate` and `prisma migrate dev`? Which one changes the database?
6. After changing the schema, we only ran `prisma generate`. Did the database change? What is missing?
7. Why does the `migrate` container (#74) run `migrate deploy` and never `migrate dev`?
8. A teammate says "use `db push`, it's faster". What do we answer?
9. Why do we create schema migrations one task at a time?

<details>
<summary>Answers</summary>

5. `generate` writes TypeScript code and never touches the database. `migrate dev` writes a SQL migration and applies it, so it changes the database.
6. No. We still need `prisma migrate dev --name <change>` to create and apply the migration.
7. `migrate deploy` only applies existing, reviewed migrations. `migrate dev` creates new ones and can ask to reset the database: it is a development command.
8. `db push` leaves no migration history. The ORM module requires versioned migrations, and #74 forbids `db push` in containers.
9. Migrations are applied in timestamp order. Two branches creating migrations in parallel can arrive out of order, and `migrate dev` may then ask to drop the development database.

</details>

**The connection**

10. Why is `DATABASE_URL` never written in `schema.prisma` or in the code?
11. Why do `migrate dev` and `studio` run inside the `web` container and not on the host?

<details>
<summary>Answers</summary>

10. It contains the database password. It is built by `docker-compose.yml` from `.env` and given only to the `web` container (ADR-0005).
11. Postgres publishes no port and lives on an internal network. The host `postgres` only exists inside Docker, where `web` is.

</details>

**The client and the singleton**

12. What does `prisma generate` produce, and why is it different in every project?
13. In `findMany`, which option filters, which sorts, which paginates? Why does `include: { title: true }` depend on the schema?
14. What happens to Postgres if every service creates its own `new PrismaClient()` and we save files 50 times in `make dev`?
15. What are `globalThis` and `import "server-only"` for in the singleton?
16. A teammate imports `prisma` in a `"use client"` component to show the lists. What happens, and what should they do instead?

<details>
<summary>Answers</summary>

12. A typed client (types and methods per model) built from our models. Another project has other models, so another client.
13. `where` filters, `orderBy` sorts, `skip`/`take` paginate. `include` follows the relation field declared in the schema (`title Title @relation(...)`).
14. Each client opens its own pool, and old pools are not closed on reload. Postgres reaches its connection limit (`too many connections`).
15. `globalThis` keeps the client between hot reloads, so it is created once. `server-only` makes the build fail if browser code imports the file.
16. The build fails because of `server-only`. The query belongs in a Server Component, a route handler or a Server Action, which sends the data to the client component.

</details>

**Prisma 7, dependencies and the build**

17. Why do we not simply run `npm install prisma` today? What goes wrong if the CLI and the client have different versions?
18. In Prisma 7, where is the database URL? What stays in the schema's `datasource` block?
19. Why does JUNO not use `dotenv`, unlike the docs?
20. Why would `env("DATABASE_URL")` break the Docker build, and `process.env.DATABASE_URL ?? ""` does not?
21. Why must `package-lock.json` be in the same PR as `package.json`?
22. Why is the `prisma` CLI a `devDependency` and `@prisma/adapter-pg` a `dependency`?
23. Why does `migrate dev` run in the container, but `npm install` on the host?
24. Which four places need the generated client? Why is the Dockerfile marker not enough?
25. The CLI is in the `build` stage but not in `runner`. Why does the app still work?

<details>
<summary>Answers</summary>

17. `latest` currently points to a Prisma 8 release candidate for the CLI, while the client is 7.10.1. Mixed major versions give incompatible generated code and confusing errors.
18. In `prisma.config.ts` (`datasource.url`). The schema's `datasource` keeps only `provider = "postgresql"`.
19. The root `.env` is not mounted into containers; `DATABASE_URL` arrives as an environment variable from `docker-compose.yml`. `dotenv` would find no file.
20. Every CLI command loads the config. `env()` throws when the variable is missing, and the build stage has no `DATABASE_URL`. `?? ""` gives an empty string, and `generate` does not need the URL.
21. `npm ci` (Docker, CI) installs only from the lockfile and fails if it does not match the `package.json` files.
22. The CLI is only used to develop and build; the app never imports it. The adapter is imported by the singleton at runtime.
23. `migrate dev` must reach Postgres, which only exists in Docker. `npm install` must write the root lockfile, which is not mounted in the dev container.
24. Docker build, dev container, CI typecheck, CI build. The marker only covers the Docker build.
25. The generated client is compiled into the app's code during `build`. The CLI is only needed to generate, not to run.

</details>

**`CODEOWNERS`**

26. What is the difference between `CODEOWNERS` requesting and requiring a review? Which one does JUNO have after #135, and why?
27. What happens if a `* @ghenriqub` line comes **after** the `prisma/` line?
28. Why does the PR that creates `CODEOWNERS` not request the schema owner's review?

<details>
<summary>Answers</summary>

26. Requesting asks the owner to review; requiring blocks the merge without the owner's approval. JUNO only requests, because "Require review from Code Owners" is off in the `main` ruleset.
27. The last matching line wins: files in `prisma/` would belong only to `@ghenriqub`.
28. GitHub uses the `CODEOWNERS` file of the base branch (`main`), where it does not exist yet.

</details>

---

## 16. Sources

Prisma (checked on 2026-11-28):

- Upgrade guide to Prisma 7: <https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7>
- Prisma 7 PostgreSQL quickstart: <https://www.prisma.io/docs/v7/prisma-orm/quickstart/postgresql>
- Prisma Config reference: <https://www.prisma.io/docs/orm/reference/prisma-config-reference>
- Versions on npm: `npm view prisma dist-tags`, `npm view @prisma/client version`

GitHub:

- About code owners: <https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners>

JUNO:

- ER diagram: `docs/database/er_diagram_mvp.md`
- Infrastructure guide: `docs/infra/README.md` (section 8, integration points)
- ADR-0001 (monorepo), ADR-0002 (runtime and pinned versions), ADR-0003 (service boundaries), ADR-0005 (configuration and secrets): `docs/architecture/adr/`
- Issues: #12 (ORM module), #135 (Prisma setup), #74 (migrations on startup), #37 (Better Auth models)
