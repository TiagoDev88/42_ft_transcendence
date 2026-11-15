# JUNO: conceptual ER diagram, MVP only (v1, movies only)

> Draft for review by the team. Not frozen. It renders on GitHub.
> **v1** replaces v0 after the TMDB proof of concept (issue #33, `docs/tmdb/using_tmdb.md`) and the team's decision that **JUNO tracks movies only**. v0 (movies and series, with episodes) is in the git history: `git show ee4bdc2:docs/database/er_diagram_mvp.md`.
> Changes from v0 are listed in [Changes from v0](#changes-from-v0).
> Keys: `PK` primary key, `FK` foreign key, `UK` unique. A comment such as "UK with title_id" means the two columns are unique **together**.
> Lines: a solid line (`--`) is an identifying relationship (only in `TitleGenre`). A dashed line (`..`) is a non-identifying relationship.

```mermaid
erDiagram
  User ||..o{ Tracking : tracks
  Title ||..o{ Tracking : "is tracked in"
  User ||..o{ Friendship : requests
  User ||..o{ Friendship : receives
  User ||..o{ TitleRating : gives
  Title ||..o{ TitleRating : receives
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
    string name
    string poster_path "nullable (v1)"
    date release_date "nullable (v1)"
    int runtime_minutes "nullable; TMDB 0 stored as null (v1)"
    datetime last_synced_at "refresh before 6 months (v1)"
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
  Tracking {
    int id PK
    int user_id FK "UK with title_id"
    int title_id FK
    string status "to_be_watched, watching, watched, dropped"
    datetime watched_at "nullable; last time watched"
    datetime updated_at
  }
  TitleRating {
    int id PK
    int user_id FK "UK with title_id"
    int title_id FK
    int value "1 to 5"
    datetime created_at
  }
```

## Changes from v0

The user and social tables (`User`, `Friendship`, `Message`, `ApiKey`) are identical to v0.

### Removed: series and episodes

JUNO tracks movies only, so these tables and columns are removed:

| Removed | Was used for |
|---|---|
| `Season` | Seasons of a series |
| `Episode` | Episodes of a season |
| `WatchedEpisode` | Episodes a user watched |
| `EpisodeRating` | Ratings of episodes |
| `Title.type` | Telling movies from series |

### Changed

| # | Table | v0 | v1 | Why |
|---|---|---|---|---|
| 1 | `Title` | `tmdb_id` UK | **same**, and enough | With movies only, one TMDB id means one title. (With series, the same id could be a movie and a series.) |
| 2 | `Title` | `poster_path`, `release_date` required | **nullable** | PoC `details`: 3 of the 10 newest movies had no poster. The frontend shows a placeholder |
| 3 | `Title` | `runtime_minutes` "movies only" | **nullable; `0` stored as `null`** | PoC `details`: TMDB returns `runtime: 0`, not `null`, when it does not know (9 of the 10 newest movies). Stored as `0`, it would make "total time watched" wrong |
| 4 | `Title` | `vote_average` "needed? open" | **removed** | Catalog sorting by rating runs on TMDB. Users' lists filter by genre only. The title page shows the rating live from TMDB. Add it back if list cards need to show it |
| 5 | `Title` | `last_synced_at` | **same column, new rule** | TMDB's terms forbid caching any data for more than 6 months. Every copy is refreshed before that (`using_tmdb.md`, section 8) |
| 6 | `Tracking` | `watched_at` "movies, nullable" | `watched_at` nullable | Everything is a movie now |

### Considered and not changed

| Idea | Decision |
|---|---|
| Rename `Title` to `Movie` | **No, for now.** Fewer changes to the other docs. The team may rename it when writing the Prisma schema |
| Remove `Genre` and `TitleGenre` | **No.** Genre is the one filter on users' own lists ("my comedies in *watching*"). It is also used by the activity dashboard bonus |
| Store overview, cast, images | **No.** Only used to show a page, so they are fetched from TMDB when the page is shown |
| Store a larger catalog for local search | **No.** Catalog search runs on TMDB. The terms also forbid derivatives of TMDB content |

## Tables and the modules they serve

| Table | Purpose | Modules |
|---|---|---|
| `User` | Accounts and profile | Standard user management · Mandatory (email/password login) |
| `Friendship` | Friend requests and friendships | User interaction · Standard user management |
| `Message` | One-to-one chat | User interaction · WebSockets (live delivery) |
| `ApiKey` | Personal keys for the public API | Public API |
| `Title` | Local minimal copy of the TMDB movies users interact with | Product base |
| `Genre` | Genre list (TMDB's 19 movie genres) | Advanced search (genre filter on users' lists) |
| `TitleGenre` | Which genres each movie has (N:M) | Advanced search |
| `Tracking` | The four lists (to be watched, watching, watched, dropped) | Product base · Advanced search (my lists) · Public API · WebSockets (live feed) |
| `TitleRating` | Ratings of movies | Product base · Public API · WebSockets (live feed) |

Modules with no table of their own: **Next.js**, **ORM** (the module is the whole schema), **WebSockets** (online status lives in memory), **Monitoring** (Prometheus has its own storage).

## Composite unique constraints

| Table | Columns that must be unique together | What it prevents |
|---|---|---|
| `Tracking` | `user_id`, `title_id` | Two statuses for the same user and movie |
| `TitleRating` | `user_id`, `title_id` | Two ratings of the same movie by one user |
| `Friendship` | `requester_id`, `addressee_id` | Repeated requests in the same direction (see open question 1) |

`TitleGenre` has a composite primary key (`title_id`, `genre_id`).

## Deleting a user

Deleting a `User` deletes everything that belongs to them (`onDelete: Cascade` in Prisma): `Tracking`, `TitleRating`, `ApiKey`, `Friendship` (both directions) and `Message` (sent and received). The rule lives in the database, so every path (our routes, the Public API, scripts) applies it. This is what the Privacy Policy promises: users can delete their data.

## Deleting a movie

No feature deletes a `Title` (a TMDB 404 keeps the local copy, see decision 9). To protect users' lists from mistakes (Prisma Studio, a seed script, a bug), the relations from `Tracking` and `TitleRating` to `Title` use `Restrict`, Prisma's default for a required relation: nothing to write, and the database refuses to delete a movie that is in someone's list or rating. `TitleGenre` rows use `Cascade`, because they only describe the movie.

## Notes

- **How a movie enters the database:** by *upsert* (insert or update, looked up by `tmdb_id`) the first time a user adds it to a list or rates it. The upsert also links its genres in `TitleGenre`.
- **Normalization on upsert:** TMDB's empty values (`0`, `""`) are stored as `null`. Requests use `language=en-US` (PoC: a missing translation returns an empty overview, not the English one).
- **Which fields come from TMDB:** everything in `Title`, `Genre` and `TitleGenre`. A refresh only rewrites these tables. User tables are the source of truth and are never rewritten by a refresh.
- **Routes identify a movie** by its TMDB id (e.g. `/api/catalog/movies/27205`), or by our own `Title.id` once it exists locally.
- **Activity dashboard (bonus):** no new table. Reads `Tracking.watched_at`, `Title.runtime_minutes` and `Genre`. Needs seed data spread over several weeks.
- **Live feed:** events come from `Tracking` (status changes) and `TitleRating`.
- Still true from v0: online status lives in memory; sessions are not modeled yet; only hashes of passwords and API keys are stored; a seed script is needed; Public API routes must match this schema (a list is the `status` column of `Tracking`, not a table).

## Open questions

Answered in v1:

| v0 question | Answer |
|---|---|
| 3. Ratings: one or two tables? Scale? | One table, `TitleRating`: there are no episodes. Scale: **whole numbers from 1 to 5** (stars, no halves). The backend rejects anything else with 400 |
| 4. Re-watches | **Not recorded.** One `Tracking` row per user and movie. Marking a movie as watched again only updates `watched_at` to the latest date. Stats count each movie once |
| 5. `vote_average`: filter locally or only through TMDB? | Only through TMDB. The column is removed (change 4) |
| 6. Is the `Season` table worth it? | Removed: movies only |
| 7. Cache validity and `last_synced_at` | No data cached for more than 6 months. Refresh rules in `using_tmdb.md`, section 9 (change 5) |
| 8. Catalog search source | Catalog search runs on TMDB (`/search/movie` and `/discover/movie`). Local queries only for the user's own lists, filtered by genre |

Still open:

1. **Friendship pair order** (unchanged from v0).
2. **Only friends can chat:** a backend rule (unchanged from v0).

Decided after v1 (2026-11-14), choosing the simplest option that keeps every module's requirements:

| Question | Decision |
|---|---|
| 9. Movie removed from TMDB (refresh returns 404) | **Keep the local copy unchanged**, with no extra column. Users' lists keep showing it from our database. Its movie page shows "Movie not found", like any TMDB 404 |
| 10. Refresh job | **On demand only, no periodic job.** A movie is refreshed when someone opens it and its `last_synced_at` is older than 30 days. JUNO lives about 6 weeks and the database is dropped after the evaluation (terms, section 1.D), so no copy reaches the 6-month limit. A periodic job is only needed if JUNO keeps running for months. Owner: Core Backend |
