# JUNO: conceptual ER diagram, MVP only (v0, draft)

> Draft for review by the team. Not frozen. It renders on GitHub.
> This version holds **only the tables the MVP needs** (14 points + mandatory requirements + product base). Bonus tables are listed at the end.
> Keys: `PK` primary key, `FK` foreign key, `UK` unique. A comment such as "UK with title_id" means the two columns are unique **together** (a composite constraint).
> Lines: a solid line (`--`) is an identifying relationship (the FK is part of the PK, only in `TitleGenre`). A dashed line (`..`) is a non-identifying relationship (the table has its own `id`).

```mermaid
erDiagram
  User ||..o{ Tracking : tracks
  Title ||..o{ Tracking : "is tracked in"
  User ||..o{ Friendship : requests
  User ||..o{ Friendship : receives
  Title ||..o{ Season : has
  Season ||..o{ Episode : has
  User ||..o{ WatchedEpisode : marks
  Episode ||..o{ WatchedEpisode : "is marked in"
  User ||..o{ TitleRating : gives
  Title ||..o{ TitleRating : receives
  User ||..o{ EpisodeRating : gives
  Episode ||..o{ EpisodeRating : receives
  Title ||--o{ TitleGenre : has
  Genre ||--o{ TitleGenre : tags
  User ||..o{ Message : sends
  User ||..o{ Message : receives
  User ||..o{ ApiKey : owns

  User {
    int id PK
    string username UK
    string email UK
    string password_hash "required in MVP"
    string avatar_path "nullable"
    datetime created_at
  }
  Friendship {
    int id PK
    int requester_id FK "UK with addressee_id"
    int addressee_id FK
    string status "pending, accepted, declined"
    datetime created_at
  }
  Message {
    int id PK
    int sender_id FK
    int receiver_id FK
    string content
    datetime created_at
  }
  ApiKey {
    int id PK
    int user_id FK
    string key_hash UK
    datetime created_at
    datetime revoked_at "nullable"
  }
  Title {
    int id PK
    int tmdb_id UK
    string type "movie or series"
    string name
    string poster_path
    date release_date
    int runtime_minutes "movies only"
    float vote_average "needed? open"
    datetime last_synced_at
  }
  Genre {
    int id PK
    int tmdb_id UK
    string name
  }
  TitleGenre {
    int title_id PK, FK
    int genre_id PK, FK
  }
  Season {
    int id PK
    int title_id FK "UK with season_number"
    int season_number
    date air_date
  }
  Episode {
    int id PK
    int season_id FK "UK with episode_number"
    int tmdb_id UK
    int episode_number
    string name
    date air_date
    int runtime_minutes
  }
  Tracking {
    int id PK
    int user_id FK "UK with title_id"
    int title_id FK
    string status "to_be_watched, watching, watched, dropped"
    datetime watched_at "movies, nullable"
    datetime updated_at
  }
  WatchedEpisode {
    int id PK
    int user_id FK "UK with episode_id"
    int episode_id FK
    datetime watched_at
  }
  TitleRating {
    int id PK
    int user_id FK "UK with title_id"
    int title_id FK
    int value "scale to decide"
    datetime created_at
  }
  EpisodeRating {
    int id PK
    int user_id FK "UK with episode_id"
    int episode_id FK
    int value "scale to decide"
    datetime created_at
  }
```

## Tables and the modules they serve

| Table | Purpose | Modules |
|---|---|---|
| `User` | Accounts and profile | Standard user management · Mandatory (email/password login) |
| `Friendship` | Friend requests and friendships | User interaction · Standard user management |
| `Message` | One-to-one chat | User interaction · WebSockets (live delivery) |
| `ApiKey` | Personal keys for the public API | Public API |
| `Title` | Local minimal copy of TMDB movies and series | Product base · Advanced search |
| `Genre` | Genre list | Advanced search (genre filter) |
| `TitleGenre` | Which genres each title has (N:M) | Advanced search |
| `Season` | Seasons of a series | Product base |
| `Episode` | Episodes of a season | Product base |
| `Tracking` | The four lists (to be watched, watching, watched, dropped) | Product base · Advanced search (my lists) · Public API |
| `WatchedEpisode` | Episodes a user has watched, with date and time | Product base · WebSockets (live feed) |
| `TitleRating` | Ratings of movies and series | Product base · Public API · WebSockets (live feed) |
| `EpisodeRating` | Ratings of episodes | Product base · WebSockets (live feed) |

Modules with no table of their own: **Next.js**, **ORM** (the module is the whole schema), **WebSockets** (online status lives in memory), **Monitoring** (Prometheus has its own storage).

## Composite unique constraints

| Table | Columns that must be unique together | What it prevents |
|---|---|---|
| `Tracking` | `user_id`, `title_id` | Two statuses for the same user and title |
| `WatchedEpisode` | `user_id`, `episode_id` | The same episode marked twice by the same user |
| `TitleRating` | `user_id`, `title_id` | Two ratings of the same title by one user |
| `EpisodeRating` | `user_id`, `episode_id` | Two ratings of the same episode by one user |
| `Season` | `title_id`, `season_number` | Two "season 1" for the same series |
| `Episode` | `season_id`, `episode_number` | Two "episode 3" in the same season |
| `Friendship` | `requester_id`, `addressee_id` | Repeated requests in the same direction (see open question 1) |

`TitleGenre` has a composite primary key (`title_id`, `genre_id`), which also prevents duplicates.

## Notes

- **Online status is not stored.** It is a live state handled by the WebSocket service.
- **Sessions are not modeled yet.** They depend on the NextAuth or JWT decision.
- **Rate limiting is not stored** in `ApiKey`. Where the request counter lives is still to decide.
- **Local copy of TMDB data is minimal:** only titles users interact with, and only the fields used to relate, filter, calculate or show lists. Overviews and cast are fetched from TMDB only when a page is shown.
- The database never stores raw passwords or raw API keys, only hashes.
- Business rules the database cannot enforce live in the backend: only friends can chat, and a `Season` must belong to a title of type `series`.
- **Seed script:** sample data (`prisma db seed`) is needed to demo and cross-test search, friends, the feed and the API.
- **Public API routes must match this schema.** A list is not a table with its own `id`: it is the `status` column of `Tracking`. Ratings live in `TitleRating` and `EpisodeRating`, not in `Tracking`. The suggested routes in `docs/product_features.md` (`/api/lists/{id}`, `/api/items/{id}/rating`) assume otherwise, and must be agreed between the Public API owner and the schema owner.

## Added later, for the bonus modules

The project has no real users, so the database can be reset (`prisma migrate reset`) and seeded again when the bonus tables are added.

| Bonus module | Change to the schema |
|---|---|
| OAuth 2.0 | New table `ExternalAccount` (`user_id` FK, `provider`, `provider_account_id`, UK on the pair). `User.password_hash` becomes nullable. |
| Notification system | New table `Notification` (`user_id` FK, `type`, `content`, `read_at` nullable, `created_at`). The single place that emits events is built in the MVP code. |
| Activity dashboard | No new table. Reads `WatchedEpisode`, `Tracking`, `Genre` and runtimes. Needs seed data spread over several weeks. |
| Health check | No new table. Backs up this database. |
| Design system | No change. |

## Open questions

1. **Friendship:** if João requests Maria and Maria requests João, how do we avoid two rows with swapped roles? Options: handle it in the backend, or store the pair in a fixed order.
2. **Chat rule "only friends can message":** a database constraint cannot check it. It must live in the backend, and the API must check it on every call.
3. **Ratings:** two tables (as drawn) or one table with a nullable title and episode? What scale (1 to 5, 1 to 10, half stars)?
4. **Re-watches:** the unique constraint on `WatchedEpisode` forbids watching the same episode twice. Do we allow re-watches?
5. **`vote_average`:** do we filter by TMDB rating locally, or only through TMDB?
6. **Seasons:** is the `Season` table worth it, or do episodes just carry `season_number`?
7. **Cache validity:** does the TMDB terms' limit on how long data can be kept affect `last_synced_at` and refresh rules? (Confirm in the official terms.)
8. **Catalog search source:** the local copy only holds titles users have interacted with, so filtering the whole catalog by genre, year and rating cannot run on it alone. Options: run catalog search through TMDB (search and discover endpoints) and use local queries only for the user's own lists, or import a larger local catalog. Linked to question 5 and to the Sprint 0 decision "local catalog or live TMDB calls".
