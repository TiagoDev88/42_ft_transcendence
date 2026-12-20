_This project has been created as part of the 42 curriculum by brmaria-, edfreder, ggoncalv, ghenriqu, tfilipe-._

# JUNO

## Description

**JUNO** is a web app to keep track of the movies you watch, and to share them with your friends in real time.

You search the movie catalog (from [TMDB](https://www.themoviedb.org/)), put each movie in one of four lists (_to be watched_, _watching_, _watched_, _dropped_) and rate it from 1 to 5 stars. Your friends see what you add and rate in a live activity feed. You can chat with them, see who is online and get notifications. A stats page shows your watching habits.


### Key features

- Sign up and log in with email and password, or with your 42 account (OAuth 2.0).
- Search, explore and filter the movie catalog; movie pages with cast, genres and ratings.
- Four personal lists, with search, filters, sorting and pagination inside them.
- Ratings from 1 to 5 stars.
- Friends: add a friend by username, accept, decline, remove, online status, and a profile page for each user.
- One-to-one chat between friends, delivered live through WebSockets.
- Live activity feed of what your friends add and rate.
- Notifications for friend requests, messages, activity and account changes, read and unread.
- Personal stats: time watched, movies per period, favourite genres, rating distribution.
- A Public API with API keys, rate limiting and Swagger documentation.
- Monitoring (Prometheus, Grafana, alerting), a status page, and automatic database backups.
- A custom design system, built mobile first.

## Instructions

### Prerequisites

| Tool                                               | Version                                |
| -------------------------------------------------- | -------------------------------------- |
| Docker Engine                                      | 24+                                    |
| Docker Compose **v2 plugin**                       | 2.20+ (`docker compose`, with a space) |
| GNU make                                           | any                                    |
| curl (for `make smoke`)                            | any                                    |
| Node.js (only to run lint or build outside Docker) | 26 (see `.nvmrc`)                      |

### Run it

```bash
git clone <repository-url> juno && cd juno
make
```

`make` creates `.env` with generated secrets, builds the images, starts every service and returns once all of them are healthy. The first run downloads images and npm packages, so it needs internet and takes a few minutes.

Then:

1. Open `.env` (created from [.env.example](.env.example)) and set `TMDB_READ_ACCESS_TOKEN` in `.env` (a free TMDB read token; never commit it) and run `make` again.
2. To sign in with 42, set `FT_CLIENT_ID` and `FT_CLIENT_SECRET` in `.env`, from an app created on the 42 intranet with the redirect URI `https://localhost:8443/api/auth/callback/intra42`.
3. Open **<https://localhost:8443>** and accept the self-signed certificate.

| Address                           | What it is                                                             |
| --------------------------------- | ---------------------------------------------------------------------- |
| <https://localhost:8443>          | JUNO                                                                   |
| <https://localhost:8443/api/docs> | Public API documentation (Swagger UI)                                  |
| <https://localhost:8443/status>   | Status page (user `admin`, password: `STATUS_PAGE_PASSWORD` in `.env`) |
| <https://localhost:8443/grafana/> | Grafana (user `admin`, password: `GRAFANA_ADMIN_PASSWORD` in `.env`)   |

### Demo data

Set `SEED_DEMO_DATA=true` in `.env` before `make` (or run `make seed` afterwards) to create four demo users (`demo_ana`, `demo_rui`, `demo_marta`, `demo_leo`) with lists, ratings, friendships and messages. Their shared password is `DEMO_PASSWORD` in [apps/web/prisma/seed-data.ts](apps/web/prisma/seed-data.ts).

### Useful commands

| Command                        | What it does                                                      |
| ------------------------------ | ----------------------------------------------------------------- |
| `make`                         | Build and start everything (evaluation mode)                      |
| `make dev`                     | Development mode with hot reload                                  |
| `make down`                    | Stop; data is kept                                                |
| `make logs` / `make ps`        | Follow the logs / list the services and their health              |
| `make smoke`                   | End-to-end check of the running stack                             |
| `make backup` / `make restore` | Take a backup now / restore the newest one                        |
| `make clean` / `make fclean`   | Delete the project's volumes / also delete the images and backups |
| `make help`                    | Every target                                                      |

The developer guide (dev mode, certificates, environment variables, CI, troubleshooting) is in [docs/infra/README.md](docs/infra/README.md).

## Team Information

Every member is also a developer, and every member can explain the whole project.

| Member       | 42 login | Role                                              | Responsibilities                                                                                                                                 |
| ------------ | -------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Bruna**    | brmaria- | Product Owner, Frontend developer                 | Product vision and scope, backlog and priorities, acceptance of finished work. Designs and builds the whole interface and the design system.     |
| **Gabriela** | ggoncalv | Project Manager / Scrum Master, Backend developer | Meetings, deadlines, risks and blockers; owns the GitHub Project. Database schema, ORM, TMDB catalog, lists, ratings and search.                 |
| **Gabriel**  | ghenriqu | Tech Lead / Architect, DevOps                     | Architecture and stack decisions (ADRs), code quality and reviews. Docker, HTTPS, CI, monitoring, backups, status page, stats and notifications. |
| **Tiago**    | tfilipe- | Developer                                         | Authentication, sessions, security, profiles, Public API and 42 OAuth.                                                                           |
| **Edgar**    | edfreder | Developer                                         | Real-time service (Socket.IO), presence, activity feed, friends and chat.                                                                        |

## Project Management

- **Method:** Kanban with weekly sprints, from Sprint 0 (9 Nov) to Sprint 5 (14 to 20 Dec, code freeze). The plan is in [docs/planning/agile_kanban_guide.md](docs/planning/agile_kanban_guide.md).
- **Board:** a GitHub Project with the columns _Open → Functional Refinement → Technical Refinement → Ready → In Progress → In Testing → In Acceptance → Done_. Each member owns an epic, and each module is an issue with its sub-issues ([docs/planning/modules_per_epic.md](docs/planning/modules_per_epic.md)).
- **Definition of Ready:** an issue enters a sprint only with acceptance criteria and a demo script ([docs/process/definition-of-ready.md](docs/process/definition-of-ready.md)).
- **Contract first:** routes and socket events were written down (`docs/api/`, `docs/realtime/events.md`) before the code, so frontend and backend could work at the same time.
- **Git:** Conventional Commits, one branch per issue, squash merge, and at least one review before merging ([docs/planning/git_conventions.md](docs/planning/git_conventions.md)). CI runs lint, type check, build, unit tests, API tests and a secret scan on every pull request.
- **Meetings:** a weekly team meeting every Monday, to review the past sprint, plan the next one and split the tasks.
- **Communication:** in person at 42 school, and in a WhatsApp group created only for this project.

## Technical Stack

| Layer          | Choice                                                                        | Why                                                                                                                                                                                                                                                                                                                                |
| -------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend       | **Next.js 16** (App Router), **React 19**, **TypeScript**, **Tailwind CSS 4** | One framework for pages and backend routes; server components keep data fetching on the server. Tailwind maps our design tokens directly.                                                                                                                                                                                          |
| UI libraries   | Radix UI (dialog, select), lucide-react icons, React Hook Form                | Accessible primitives under our own components; forms validated with the same schemas as the server.                                                                                                                                                                                                                               |
| Backend        | **Next.js route handlers** (in `apps/web`)                                    | The API lives next to the pages that use it, in one TypeScript codebase.                                                                                                                                                                                                                                                           |
| Real time      | **Socket.IO** in a separate service (`apps/realtime`, Express)                | Long-lived connections stay out of the web server; the web app sends it events through an internal channel.                                                                                                                                                                                                                        |
| Database       | **PostgreSQL** with **Prisma 7**                                              | Our data is relational (users, friendships, lists, messages all point to each other), so we wanted foreign keys, unique constraints and transactions that keep it consistent when two requests arrive at the same moment. PostgreSQL is free, mature and runs well in Docker. Prisma gives typed queries and versioned migrations. |
| Authentication | **Better Auth**                                                               | Sessions in the database, hashed and salted passwords, and OAuth (42) without writing the security-critical parts by hand.                                                                                                                                                                                                         |
| Validation     | **Zod 4** in a shared package (`packages/shared`)                             | One set of schemas for the browser, the API and the realtime service.                                                                                                                                                                                                                                                              |
| External data  | **TMDB API**                                                                  | The movie catalog; only the movies users interact with are copied into our database.                                                                                                                                                                                                                                               |
| Edge           | **nginx**                                                                     | HTTPS and `wss://` for every connection, routing, and rate limits on sensitive routes.                                                                                                                                                                                                                                             |
| Monitoring     | **Prometheus**, **Grafana**, **Alertmanager**, postgres-exporter              | Metrics, dashboards and alerts, provisioned as code.                                                                                                                                                                                                                                                                               |
| Infrastructure | **Docker Compose**, GNU make, GitHub Actions                                  | One command to run everything; the same checks locally and in CI.                                                                                                                                                                                                                                                                  |

The architecture decisions and their alternatives are recorded in [docs/architecture/adr/](docs/architecture/adr/).

## Database Schema

PostgreSQL, managed with Prisma ([apps/web/prisma/schema.prisma](apps/web/prisma/schema.prisma)). The full diagram and the reasons behind each decision are in [docs/database/er_diagram_mvp.md](docs/database/er_diagram_mvp.md).

```mermaid
erDiagram
    User ||--o{ Session : "logs in with"
    User ||--o{ Account : "signs in through"
    User ||--o{ Tracking : "keeps in a list"
    User ||--o{ TitleRating : rates
    User ||--o{ Friendship : "sends or receives"
    User ||--o{ Message : "sends or receives"
    User ||--o{ ApiKey : owns
    User ||--o{ Notification : receives
    Title ||--o{ Tracking : "is in"
    Title ||--o{ TitleRating : "is rated in"
    Title ||--o{ TitleGenre : has
    Genre ||--o{ TitleGenre : "is part of"
```

| Table          | What it holds                                     | Key fields (type)                                                                                                                            |
| -------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`         | Accounts and profiles                             | `id` uuid · `username` text, unique · `email` text, unique · `name` text · `image` text, optional · `bio` text, optional                     |
| `Session`      | One row per logged-in browser                     | `token` text, unique · `expiresAt` timestamp · `userId` uuid → User                                                                          |
| `Account`      | How a user logs in: password or 42                | `providerId` text (`credential` or `intra42`) · `password` text, the hash, optional · `userId` uuid → User                                   |
| `Verification` | Temporary codes (required by Better Auth)         | `identifier` text · `value` text · `expiresAt` timestamp                                                                                     |
| `Title`        | Local copy of the TMDB movies users interact with | `id` int · `tmdbId` int, unique · `title` text · `releaseDate` date, optional · `posterPath` text, optional · `runtimeMinutes` int, optional |
| `Genre`        | TMDB's movie genres                               | `id` int · `tmdbId` int, unique · `name` text                                                                                                |
| `TitleGenre`   | Which genres each movie has (N:M)                 | `titleId` int → Title · `genreId` int → Genre                                                                                                |
| `Tracking`     | The four lists                                    | `status` enum (to be watched, watching, watched, dropped) · `userId` uuid → User · `titleId` int → Title · unique (`userId`, `titleId`)      |
| `TitleRating`  | Ratings                                           | `value` int, 1 to 5 · `userId` uuid → User · `titleId` int → Title · unique (`userId`, `titleId`)                                            |
| `Friendship`   | Friend requests and friendships                   | `status` enum (pending, accepted, declined) · `requesterId` uuid → User · `addresseeId` uuid → User                                          |
| `Message`      | One-to-one chat                                   | `content` text · `readAt` timestamp, optional · `senderId` uuid → User · `receiverId` uuid → User                                            |
| `ApiKey`       | Personal keys for the Public API                  | `name` text · `prefix` text · `keyHash` text, unique · `lastUsedAt` timestamp, optional · `userId` uuid → User                               |
| `Notification` | Stored notifications                              | `type` enum · `readAt` timestamp, optional · `entityKey` text, optional · `userId` uuid → User · `actorId` uuid → User, optional             |

Better Auth's tables use uuid ids; our own tables use auto-increment integers. Deleting a user deletes their sessions, lists, ratings, friendships, messages, keys and notifications.

## Features List

| Feature                             | What it does                                                                                               | Who                                           |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Sign up, log in, log out            | Email and password accounts, database sessions, protected pages and routes                                 | Tiago (back), Bruna (front)                   |
| Sign in with 42                     | OAuth 2.0 login, and linking 42 to an existing account                                                     | Tiago (back), Bruna (front), Gabriel (config) |
| Profile                             | Edit name, username and bio, avatar upload with a default, change password, delete account                 | Tiago (back), Bruna (front)                   |
| Movie catalog                       | TMDB client, movie pages, genres, caching                                                                  | Gabriela (back), Bruna (front)                |
| Advanced search                     | Explore with filters (genre, year, rating), sorting and pagination; search by name; search inside my lists | Gabriela (back), Bruna (front)                |
| Lists and ratings                   | Four lists per user and 1 to 5 star ratings, safe under concurrent requests                                | Gabriela (back), Bruna (front)                |
| Friends                             | Send, accept, decline and remove requests; friends list; other users' profiles                             | Edgar (back), Bruna (front)                   |
| Online presence                     | Who of my friends is online, live                                                                          | Edgar (back), Bruna (front)                   |
| Live activity feed                  | Friends' list and rating changes appear instantly, with catch-up after a reconnection                      | Edgar, Gabriela (events), Bruna (front)       |
| Chat                                | Persisted one-to-one messages between friends, delivered live, with unread counts                          | Edgar (back), Bruna (front)                   |
| Notifications                       | Live in-app notifications; read, unread and delete                                                         | Gabriel (back), Bruna (review)                |
| Stats                               | Personal stats page and API                                                                                | Gabriel, Bruna (charts), Gabriela (data)      |
| Public API                          | API keys (create, list, revoke), 60 requests per minute per user, GET/POST/PUT/DELETE routes, Swagger page | Tiago (back), Bruna (keys page)               |
| Design system                       | Tokens, logo, reusable components and a documentation page at `/design-system`                             | Bruna                                         |
| Privacy Policy and Terms of Service | Pages linked from the footer                                                                               | Bruna                                         |
| Infrastructure                      | One-command deploy, HTTPS everywhere, `.env` secrets, CI, migrations on startup, nginx rate limits         | Gabriel                                       |
| Monitoring                          | Prometheus metrics, Grafana dashboards, alerting rules, protected access                                   | Gabriel                                       |
| Status page and backups             | Health endpoints, status page, scheduled backups and a tested restore                                      | Gabriel                                       |
| Demo data                           | Seed script with four demo users                                                                           | Gabriela                                      |

## Modules

The subject requires 14 points; Major modules are worth 2 and Minor modules 1. JUNO implements **14 points** and **5 bonus points**.

| #   | Module                                                                                                                    | Type  | Pts    | Why we chose it                                          | How it is implemented                                                                                  | Who             |
| --- | ------------------------------------------------------------------------------------------------------------------------- | ----- | ------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------- |
| 1   | Use a framework for both the frontend and backend                                                                         | Major | 2      | One TypeScript codebase for pages and API                | Next.js App Router: server components and route handlers                                               | Bruna, Gabriela |
| 2   | Use an ORM for the database                                                                                               | Minor | 1      | Typed queries and safe migrations                        | Prisma with versioned migrations, applied on startup                                                   | Gabriela        |
| 3   | Implement advanced search functionality with filters, sorting, and pagination                                             | Minor | 1      | Finding movies is the core of a movie tracker            | TMDB explore and search, plus search inside my lists, all combined in one request                      | Gabriela, Bruna |
| 4   | Standard user management and authentication                                                                               | Major | 2      | Needed by every social feature                           | Profiles, avatar upload, friends with online status, profile pages                                     | Tiago, Bruna, Edgar |
| 5   | A public API to interact with the database with a secured API key, rate limiting, documentation, and at least 5 endpoints | Major | 2      | Lets users reach their lists from outside JUNO           | Hashed API keys, per-user limit with `429`, 7 endpoints, OpenAPI and Swagger UI                        | Tiago           |
| 6   | Implement real-time features using WebSockets or similar technology                                                       | Major | 2      | Seeing friends' activity live is what makes JUNO social  | Separate Socket.IO service, session check on the handshake, rooms per user, reconnection with catch-up | Edgar           |
| 7   | Allow users to interact with other users                                                                                  | Major | 2      | Chat, profiles and friends are what the product is about | Friends system, public profiles, chat between friends                                                  | Edgar, Bruna    |
| 8   | Monitoring system with Prometheus and Grafana                                                                             | Major | 2      | Shows how the stack behaves, and alerts when it breaks   | Metrics in every service, exporters, provisioned dashboards, alerting rules                            | Gabriel         |
|     | **Total**                                                                                                                 |       | **14** |                                                          |                                                                                                        |                 |

**Bonus**

| #   | Module                                                                           | Type  | Pts   | Why we chose it                                                                                   | How it is implemented                                                                                            | Who            |
| --- | -------------------------------------------------------------------------------- | ----- | ----- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------- |
| 9   | Implement remote authentication with OAuth 2.0                                   | Minor | 1     | Every 42 student already has an account; signing in with it removes a password                    | Sign in with 42 and linking 42 to an existing account, through Better Auth's generic OAuth                       | Tiago, Bruna   |
| 10  | Custom-made design system with reusable components                               | Minor | 1     | A consistent, accessible interface on every screen, mobile first, built faster from shared pieces | Design tokens, colour palette, typography, icons, logo and reusable components, documented at `/design-system`   | Bruna          |
| 11  | Health check and status page system with automated backups and disaster recovery | Minor | 1     | Users' lists and messages must survive a crash, and we must see when a service is down            | Health endpoints per service, status page, scheduled PostgreSQL and avatar backups, `make restore`, tested in CI | Gabriel        |
| 12  | User activity analytics and insights dashboard                                   | Minor | 1     | Seeing your own watching habits is a classic feature of movie trackers                            | Personal stats page with charts: time watched, movies per period, genres, rating distribution                    | Gabriel, Bruna |
| 13  | A complete notification system for all creation, update, and deletion actions    | Minor | 1     | Friends' requests and messages need to reach you even when you are on another page                | Notifications stored in the database and pushed live through the realtime service; read, unread and delete       | Gabriel        |
|     | **Bonus total**                                                                  |       | **5** |                                                                                                   |                                                                                                                  |                |

## Individual Contributions

What each member built, taken from the merged pull requests. Each member adds the challenges they faced and how they solved them.

### Bruna (Product Owner, Frontend)

- Product scope, backlog, Definition of Ready, acceptance of finished work.
- Design (screens, design tokens, JUNO logo) and the design system bonus.
- Every screen of the app: log in and sign up, overview, discover, movie page, my lists, rating control, profiles, edit profile, friends, chat, activity, API keys page, Privacy Policy and Terms of Service.
- Socket client and connection status, and the move from mock data to the real routes.
- Challenges:
  - **Learning Next.js** (App Router, server and client components, caching) while building the screens. I learned it screen by screen, starting from a simple base layout, and wrote down the decisions in [docs/frontend/decisions.md](docs/frontend/decisions.md).
  - **Building a good design system** with components that really are reusable. I defined the tokens first ([docs/frontend/design-tokens.md](docs/frontend/design-tokens.md)), then the list of shared components ([docs/frontend/components.md](docs/frontend/components.md)), and documented them on the `/design-system` page.
  - **Making sure the design flow made sense** from one screen to the next. I drew every screen before building it ([docs/frontend/screens.md](docs/frontend/screens.md)), mobile first, and checked each flow against the product scope.
  - **Reviewing pull requests as Product Owner:** checking my teammates' technical decisions against the product and the subject. Writing the contracts first and accepting each change in the app before closing its issue made these reviews possible.

### Gabriela (Project Manager, Backend)

- Planning documents, board and pull request flow.
- Database design, Prisma setup and schema, seed script with demo data.
- TMDB client, catalog, lists and ratings services and routes, Advanced search backend.
- Concurrency management for lists and ratings.
- Challenges:
  - **A migration that kept repeating itself.** Every new migration changed tables I had not touched. Comparing the schema with the database showed that one default value was written differently from how PostgreSQL stores it; writing it the same way fixed it.
  - **TMDB does not warn about mistakes.** A misspelled filter just returns movies without the filter, and empty values come as `""` or `0`. So every filter is checked before it is sent, empty values become `null`, and tests cover each rule.
  - **Two requests at the same moment**. Adding the same movie twice at once must not create two entries. The database refuses duplicates, and the backend tries again when two requests collide.
  - **A cache shared by every user.** Movie data from TMDB is kept in memory for everyone, so each user's own list and rating are added afterwards, never stored in the shared cache.
  - **Working in parallel with four teammates.** My routes needed code from pull requests that were not merged yet. Writing the contracts first and clearly marking temporary copies let me keep working without waiting.

### Gabriel (Tech Lead, DevOps)

- Architecture decision records, monorepo, Docker images, Compose stack, Makefile.
- nginx with TLS and `wss://`, `.env` and secret generation, CI (lint, type check, build, tests, secret scan).
- Migrations on startup, Prometheus, exporters, Grafana dashboards, alerting rules.
- Status page, automated backups and restore, stats page and API, notification system, nginx rate limits.
- Challenges:
  - **Two Docker setups, one command.** The 42 cluster machines run Docker rootless (no ports below 1024, container root is the user), but the evaluation runs on a Debian VM with rootful Docker. I made the defaults work rootless (port 8443) and made `make env` detect the user and group ids, so both setups only differ in `.env` ([ADR-0006](docs/architecture/adr/0006-run-modes-and-evaluation-environment.md)).
  - **Secrets for five people without sharing a file.** A committed `.env` is a leaked one. `make env` generates a unique set of secrets per member (mode `600`), each container receives only its own variables, and Gitleaks scans the whole Git history in CI ([ADR-0005](docs/architecture/adr/0005-configuration-and-secrets.md)).
  - **A backup that does not destroy itself.** With one backup version and a backup at every start, `make clean` followed by `make` would have replaced the only good copy with an empty database. A database with no accounts never replaces a backup that has some, backups live outside the Docker volumes, and the restore runs in one transaction. CI restores a backup on every pull request ([ADR-0009](docs/architecture/adr/0009-backups-and-status-page.md)).
  - **Alerts that fire in a live demo, but never by accident.** An alert must show up within the evaluation, yet a single failed scrape must not trigger it. Every rule waits one minute (`for: 1m`), so a stopped service fires in about 1.5 minutes. The rules are unit-tested with `promtool` when the image is built, `make smoke` checks that nothing fires on a healthy stack, and when the database is down Alertmanager mutes the error-rate alert, so the cause shows instead of the symptom.
  - **Leading without becoming the bottleneck.** Five people working after hours cannot all wait for one reviewer. I wrote the decisions down before the code (the ADRs and the [observability contract](docs/architecture/adr/0008-observability-and-health-contract.md)), so each owner could add metrics and health endpoints to their own service while building it. `CODEOWNERS` requests my review on infra files without making it required to merge.

### Tiago (Developer, Identity and Security)

- Sign up, log in, log out, protected pages and routes, internal session endpoint for realtime.
- Shared validation schemas and error format.
- Profile routes: edit profile, avatar upload, change password, delete account.
- API keys, Public API routes, rate limiting, OpenAPI document and Swagger page.
- Sign in with 42 and linking a 42 account; limits on password guessing; only the Better Auth routes we use are open.
- Challenges:
  - **Building the login on top of Better Auth.** Calling it from our own routes skips some of its protections. I made the routes accept only JSON and added our own limit on password guessing.
  - **Not forgetting to protect a private route.** I wrote `withUser`, which wraps the route and only runs it when there is a session.
  - **Sharing the login with the realtime service,** which has no access to the database. I built an internal route, protected by a secret, that says who the user is.
  - **Linking a 42 account safely.** We do not verify emails, so accounts are never joined by email: the user links 42 from Edit profile, with their password.

### Edgar (Developer, Real-Time Social Hub)

- Socket.IO proof of concept, socket events contract, session check on the handshake.
- Single place that emits events, online presence, friends API.
- Persisted chat between friends, friends activity feed.
- Tests for recipient isolation, reconnection and concurrent friend requests.
- Challenges:
  - **Validating a web session from a separate realtime service.** The socket service does not own the login session, so I forwarded the session cookie to a protected internal endpoint and revalidated it on every reconnect. If the session has expired, the socket is rejected and the user is sent back to login.
  - **Keeping presence accurate during reconnects and across multiple tabs.** A user can have several sockets open, and a short network interruption should not broadcast them as offline. I tracked sockets per user, delayed the offline event briefly, and tested that reconnects restore rooms and presence without a false offline update.
  - **Sending realtime events only to the right people.** A broadcast to the whole socket server could expose private messages or friend events. I routed emissions through user rooms and tested that only the recipients, across all their tabs, receive each event.
  - **Handling two friend requests at the same time.** If both people send a request simultaneously, the result must be one friendship, not duplicate rows. I added a smoke test for opposite requests and checked that request and acceptance events reach only the involved users.

## Known Limitations

- Movies only: TV series are out of scope.
- Tested on the latest stable Google Chrome, as the subject requires.
- Local HTTPS uses a self-signed certificate, so the browser shows a warning the first time.
- The catalog needs a TMDB token and internet access; sign in with 42 needs a 42 OAuth app.
- A 42 account can be linked from Edit profile, but not unlinked from the app (left out during the code freeze, #236).

## Resources

### References

- [Next.js documentation](https://nextjs.org/docs) and [React documentation](https://react.dev/)
- [Prisma documentation](https://www.prisma.io/docs)
- [Better Auth documentation](https://www.better-auth.com/docs)
- [Socket.IO documentation](https://socket.io/docs/v4/)
- [TMDB API documentation](https://developer.themoviedb.org/docs)
- [Tailwind CSS documentation](https://tailwindcss.com/docs)
- [Prometheus](https://prometheus.io/docs/) and [Grafana](https://grafana.com/docs/) documentation
- [Conventional Commits](https://www.conventionalcommits.org/)

This product uses the TMDB API but is not endorsed or certified by TMDB.

### Use of AI

We used AI assistants for:

- **Documentation:** drafting and reviewing the documents in `docs/` (decisions, contracts, guides).
- **Design:** creating the design canvas with the first drafts of the screens and components ([docs/frontend/screens.md](docs/frontend/screens.md)), which we then adapted to JUNO.
- **Pull requests:** writing the replies to review comments on our pull requests.
- **This README:** drafting its structure and text, checked against the subject and the code.
- **Task and deadline tracking:** following the progress of the board and planning which issues to focus on first.
