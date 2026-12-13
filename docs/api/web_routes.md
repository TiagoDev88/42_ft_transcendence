# Web routes: catalog, lists and ratings

This is the proposed contract for the routes the website calls for movies, lists and ratings (#160). It lets the frontend build its screens with mocks while the backend is being built; it does not mean these routes are implemented yet. Implementation: Product Base (#158) and Advanced search (#13).

The movie data in the examples is real: fetched from TMDB on 2026-11-29 (movie 27205, *Inception*). JUNO values (`junoRating`, dates, statuses) are illustrative.

The response types are exported from `@juno/shared` (`packages/shared/src/movies.ts`, `lists.ts` and `http.ts`). The Public API (#15) reuses the same `tracking` and `ratings` services, so the list and rating rules below are the same on both sides (`docs/auth/decisions.md`, D-3).

## Conventions

- **Every route needs a session** (the website's pages are protected). The user is the one of the session cookie: no user id ever appears in a URL or a body. How to protect a route: [`docs/auth/protecting_routes.md`](../auth/protecting_routes.md).
- **`/api/me/...`** means "the logged-in user". **`/api/catalog/...`** is the movie catalog, searched live on TMDB through our backend.
- **Identity in the path** (`{status}`, `{tmdbId}`), **filters and sorting in the query string**.
- **Our names, in camelCase**, never TMDB's (`posterPath`, not `poster_path`). The movie name is `title`, as in the realtime events.
- **Every field is always present**; `null` when there is no value.
- **Dates are ISO 8601 strings**: `"2010-07-15"` for a release date, UTC timestamps such as `"2026-11-29T14:03:00.000Z"` for our own dates.
- **Movies are identified by their TMDB id; lists by their status**: `to_be_watched`, `watching`, `watched`, `dropped`.
- **Images are paths, not URLs** (`posterPath`, `backdropPath`, `profilePath`). The frontend builds the URL with the size each screen needs: `https://image.tmdb.org/t/p/` + size + path (`docs/tmdb/using_tmdb.md`, section 10). A `null` image shows our placeholder.
- **Three different ratings**, never mixed: TMDB's (`voteAverage`, 0 to 10, live from TMDB, shown as text "TMDB 7.8"), the JUNO users' average (`junoRating`, 1 to 5) and mine (`myRating`, whole stars from 1 to 5).

## Pagination

Paginated routes return a `Paginated<T>` envelope:

```json
{
  "page": 1,
  "totalPages": 42,
  "totalResults": 837,
  "results": []
}
```

- 20 results per page.
- On catalog routes, `totalPages` is capped at **500** (TMDB rejects page 501).
- An empty result is **200** with `"results": []` and `"totalResults": 0`, not an error.
- `totalPages` is `ceil(totalResults / 20)`, so an empty result has `"totalPages": 0`. The frontend hides the pager when `totalPages <= 1`.
- A valid `page` after the last one is **200** with `"results": []` (the other fields keep their real values), not an error.

## Errors

Every error has the same body, `ApiErrors`:

```json
{ "errors": { "sort": "Must be one of: recent, popular, top" } }
```

- **Errors about a field** use the field's name **in this contract** as the key (`sort`, `page`, `tmdbId`, `value`), as agreed in #154 (D-2, #40). Several invalid fields give several keys.
- **Errors that belong to no field** use the key `"_"`: `{ "errors": { "_": "You need to log in" } }`. The frontend shows known field keys under their input and `"_"` in a toast.

| Code | When | Example body |
|---|---|---|
| **400** | Invalid parameter or body | `{ "errors": { "page": "Must be a whole number from 1 to 500" } }` |
| **401** | No session | `{ "errors": { "_": "You need to log in" } }` |
| **404** | The movie does not exist on TMDB; the movie is not in this list; there is no rating to remove | `{ "errors": { "tmdbId": "Movie not found" } }` |
| **409** | Rating a movie I have not watched (see "My ratings") | `{ "errors": { "tmdbId": "Rate a movie after watching it" } }` |
| **502** | TMDB failed, or our TMDB token is invalid | `{ "errors": { "_": "Catalog unavailable, try again" } }` |
| **503** | Too many requests to TMDB; or the database is too busy to save a list or rating change right now (see below) | `{ "errors": { "_": "Too many requests, try again later" } }` |
| **500** | A bug on our side | `{ "errors": { "_": "Something went wrong" } }` |

Errors never expose how the server works inside: no TMDB URL, token, stack trace or database message.

**Busy database (503).** Changes to lists and ratings are saved in a strict transaction, so two changes at the same moment never leave wrong data. When two of them may have crossed, the database cancels one, and the server tries it again by itself, up to 8 times with a short random wait. If every attempt is cancelled, the answer is 503 and **nothing was saved**: the client can send the same request again.

**One exception to "lists work when TMDB is down":** adding a movie to a list **for the first time** needs TMDB, to create our local copy of the movie. If TMDB is down at that moment, the route answers **502**. Movies already stored work as usual.

---

## Catalog

The catalog comes from TMDB. Each movie in a result also has **my** `myStatus` and `myRating` (so a card can show its list badge and my stars), read from our database with one query per page. So these routes need both TMDB and our database.

### `GET /api/catalog/search`

Search movies by title. TMDB orders the results by relevance; this route has no filters and no sorting (TMDB ignores them on text search).

- **Type:** route handler
- **Name / path:** `GET /api/catalog/search?q=&page=`
- **Input:** `q` (required, 1 to 100 characters, trimmed, no control characters) · `page` (optional, 1 to 500, default 1)
- **Output (success):** 200 · `Paginated<MovieSummary>`
- **Errors:** 400 (`q`, `page`) · 401 · 502 · 503
- **Shared type:** `Paginated<MovieSummary>`
- **Ready on:** Sprint 3 (#13)

```json
{
  "page": 1,
  "totalPages": 1,
  "totalResults": 12,
  "results": [
    {
      "tmdbId": 27205,
      "title": "Inception",
      "posterPath": "/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg",
      "releaseDate": "2010-07-15",
      "genreIds": [28, 878, 80],
      "voteAverage": 8.373,
      "myStatus": "watching",
      "myRating": null
    }
  ]
}
```

### `GET /api/catalog/explore`

Browse the catalog with filters, sorting and pagination (the Advanced search module). All parameters are optional and combine.

- **Type:** route handler
- **Name / path:** `GET /api/catalog/explore?genre=&year=&minRating=&sort=&page=`
- **Input:** `genre` (a TMDB genre id from `GET /api/catalog/genres`) · `year` (1900 to the current year) · `minRating` (TMDB's rating, a number from 0 to 10, with up to two decimals) · `sort` (`recent`, `popular`, `top`; default `popular`) · `page` (1 to 500, default 1)
- **Output (success):** 200 · `Paginated<MovieSummary>`, same shape as `search`
- **Errors:** 400 (`genre`, `year`, `minRating`, `sort`, `page`) · 401 · 502 · 503
- **Shared type:** `Paginated<MovieSummary>`, `CatalogSort`
- **Ready on:** Sprint 3 (#13)

What each `sort` means (the backend adds hidden rules, `docs/tmdb/using_tmdb.md` section 5):

| `sort` | Order | Hidden rule |
|---|---|---|
| `recent` | Newest release first | Released movies only, with at least 50 votes |
| `popular` | TMDB's popularity | None |
| `top` | Highest TMDB rating ("Rating, high to low") | At least 1000 votes |

**`minRating`** keeps movies whose TMDB rating is at least that value (the "Minimum rating" filter). The backend also requires at least 50 votes, so a movie rated 10 by a single voter does not pass (same lesson as the sort orders). Checked against TMDB on 2026-12-01: comedies with `minRating=8` gave 152 movies, the lowest rated 8.

### `GET /api/catalog/genres`

The genre list, for the Explore filter (TMDB has 19 movie genres). Not paginated.

- **Type:** route handler
- **Name / path:** `GET /api/catalog/genres`
- **Input:** none
- **Output (success):** 200 · `Genre[]`
- **Errors:** 401 · 502 · 503
- **Shared type:** `Genre`
- **Ready on:** Sprint 3 (#13)

```json
[
  { "id": 28, "name": "Action" },
  { "id": 35, "name": "Comedy" },
  { "id": 878, "name": "Science Fiction" }
]
```

### `GET /api/catalog/movies/{tmdbId}`

The movie page. Always live from TMDB (cached for hours), whether the user came from a search or from their lists. Adds the JUNO users' average rating and the user's own status and rating. The directors come from the credits that TMDB already returns with the movie (no extra request).

- **Type:** route handler
- **Name / path:** `GET /api/catalog/movies/{tmdbId}`
- **Input:** `tmdbId` in the path (a positive whole number)
- **Output (success):** 200 · `MovieDetails`
- **Errors:** 400 (`tmdbId`) · 401 · 404 (`tmdbId`: "Movie not found") · 502 · 503
- **Shared type:** `MovieDetails`
- **Ready on:** Sprint 3 (#158)

```json
{
  "tmdbId": 27205,
  "title": "Inception",
  "originalTitle": "Inception",
  "posterPath": "/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg",
  "backdropPath": "/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg",
  "releaseDate": "2010-07-15",
  "voteAverage": 8.373,
  "overview": "Cobb, a skilled thief who commits corporate espionage by infiltrating the subconscious of his targets is offered a chance to regain his old life as payment for ...",
  "runtimeMinutes": 148,
  "genres": [
    { "id": 28, "name": "Action" },
    { "id": 878, "name": "Science Fiction" },
    { "id": 80, "name": "Crime" }
  ],
  "directors": ["Christopher Nolan"],
  "cast": [
    { "name": "Leonardo DiCaprio", "character": "Dom Cobb", "profilePath": "/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg" }
  ],
  "junoRating": { "average": 4.2, "count": 12 },
  "myStatus": "watching",
  "myRating": null
}
```

- `junoRating`: the average of JUNO users' ratings (1 to 5) and how many there are; `null` when nobody in JUNO rated the movie.
- `myStatus`: `null` when the movie is in none of my lists. `myRating`: `null` when I have not rated it.
- `originalTitle`: the title in the original language (e.g. "Anatomie d'une chute"); the same as `title` for many movies, as here.
- `directors`: usually one name; an empty list when TMDB has none.
- `cast`: the first actors only (up to 10). `profilePath` is a path, like `posterPath`.
- `overview` is shortened in this example.

---

## My lists

Lists come from our database only: they never call TMDB, so they keep working when TMDB is down. A `ListItem` has no `voteAverage`, because TMDB's rating is not stored. Its `backdropPath` comes from our local copy of the movie (stored with the poster when the movie is first added to a list).

### `GET /api/me/lists`

The summary of my lists: the latest movies of each list (for the home page rows) and how many movies each list has (for the sidebar and the tabs, on every page). Full lists come paginated from `GET /api/me/lists/{status}`.

- **Type:** route handler
- **Name / path:** `GET /api/me/lists`
- **Input:** none
- **Output (success):** 200 · `ListsOverview`: `lists` has up to **12 movies per list**, last change first; `counts` has the total of each list, whatever `lists` returns. The four keys are always present in both; an empty list is `[]` with a count of `0`.
- **Errors:** 401
- **Shared type:** `ListsOverview`, `ListItem`
- **Ready on:** Sprint 3 (#158)

```json
{
  "lists": {
    "to_be_watched": [],
    "watching": [
      {
        "tmdbId": 27205,
        "title": "Inception",
        "posterPath": "/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg",
        "backdropPath": "/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg",
        "releaseDate": "2010-07-15",
        "genreIds": [28, 878, 80],
        "runtimeMinutes": 148,
        "status": "watching",
        "watchedAt": null,
        "updatedAt": "2026-11-29T14:03:00.000Z",
        "myRating": null
      }
    ],
    "watched": [],
    "dropped": []
  },
  "counts": {
    "to_be_watched": 0,
    "watching": 1,
    "watched": 0,
    "dropped": 0
  }
}
```

### `GET /api/me/lists/{status}`

One list, with search, filters, sorting and pagination combined in one request (the Advanced search module).

- **Type:** route handler
- **Name / path:** `GET /api/me/lists/{status}?q=&genre=&sort=&page=`
- **Input:** `status` in the path · `q` (text in the title, 1 to 100 characters, trimmed, no control characters) · `genre` (a TMDB genre id) · `sort` (`updated`, `name`, `release`; default `updated`) · `page` (default 1). All query parameters are optional and combine.
- **Output (success):** 200 · `Paginated<ListItem>`, 20 per page
- **Errors:** 400 (`status`, `q`, `genre`, `sort`, `page`) · 401
- **Shared type:** `Paginated<ListItem>`, `ListSort`
- **Ready on:** Sprint 3 (read in #158; search parameters in #13)

| `sort` | Order |
|---|---|
| `updated` | Last change first |
| `name` | Title, A to Z |
| `release` | Newest release first |

### `POST /api/me/lists/{status}/movies`

Put a movie in a list. A movie is in one list at most: if it is in another list, it is **moved** (no 409). Same rule as the Public API, agreed by Tiago and Bruna in #154 (#48).

- **Type:** route handler
- **Name / path:** `POST /api/me/lists/{status}/movies`
- **Input:** `status` in the path · body `AddToListRequest`: `{ "tmdbId": 27205 }`
- **Output (success):** **201** when the movie was in none of my lists · **200** when it was moved from another list, or was already in this one (nothing changes) · `ListItem`
- **Errors:** 400 (`status`, `tmdbId`) · 401 · 404 (`tmdbId`: "Movie not found") · 502 · 503 (TMDB, the first time a movie is stored; or a busy database, see "Errors")
- **Shared type:** `AddToListRequest`, `ListItem`
- **Ready on:** Sprint 3 (#158)

Moving a movie to `watched` sets `watchedAt` to now; moving it to `watched` again updates it (re-watches are not counted twice).

Moving a movie to `to_be_watched` also removes my rating, if any: a movie I have not watched cannot be rated (see "My ratings").

The response is a `ListItem`, as in `GET /api/me/lists`.

### `DELETE /api/me/lists/{status}/movies/{tmdbId}`

Remove a movie from a list. My rating of the movie, if any, is removed too (see "My ratings").

- **Type:** route handler
- **Name / path:** `DELETE /api/me/lists/{status}/movies/{tmdbId}`
- **Input:** `status` and `tmdbId` in the path
- **Output (success):** 204, no body
- **Errors:** 400 (`status`, `tmdbId`) · 401 · 404 (`tmdbId`: "Movie not in this list"; nothing is removed when the movie is in another list) · 503 (busy database, see "Errors")
- **Shared type:** none
- **Ready on:** Sprint 3 (#158)

---

## My ratings

**You can only rate a movie you have watched**, at least in part: a movie in one of my lists with status `watched`, `watching` or `dropped`. So:

- rating a movie that is in none of my lists, or in `to_be_watched`, answers **409**;
- removing a movie from my lists, or moving it to `to_be_watched`, also removes my rating.

`Tracking` and `TitleRating` are separate tables with no foreign key between them, so the database does not remove the rating by itself: the service removes the list entry and the rating in the same transaction.

### `PUT /api/me/movies/{tmdbId}/rating`

Set or change my rating of a movie I have watched. The movie is already stored locally (it is in one of my lists), so this route never calls TMDB.

- **Type:** route handler
- **Name / path:** `PUT /api/me/movies/{tmdbId}/rating`
- **Input:** `tmdbId` in the path · body `RateMovieRequest`: `{ "value": 4 }`, a whole number from 1 to 5
- **Output (success):** 200 · `MyRating`
- **Errors:** 400 (`tmdbId`, `value`) · 401 · 409 (`tmdbId`: "Rate a movie after watching it": the movie is in none of my lists, or in `to_be_watched`) · 503 (busy database, see "Errors")
- **Shared type:** `RateMovieRequest`, `MyRating`
- **Ready on:** Sprint 3 (#158)

```json
{ "tmdbId": 27205, "value": 4 }
```

### `DELETE /api/me/movies/{tmdbId}/rating`

Remove my rating of a movie. The product allows it (`product_features.md`, #93). Whether the Public API adds the same route is Tiago's call.

- **Type:** route handler
- **Name / path:** `DELETE /api/me/movies/{tmdbId}/rating`
- **Input:** `tmdbId` in the path
- **Output (success):** 204, no body
- **Errors:** 400 (`tmdbId`) · 401 · 404 (`tmdbId`: "No rating to remove")
- **Shared type:** none
- **Ready on:** Sprint 3 (#158)

---

## Activity feed

### `GET /api/activity`

The latest list and rating activity from my accepted friends, newest first.

- **Type:** route handler
- **Name / path:** `GET /api/activity?since=&limit=`
- **Input:** optional `since` (ISO 8601 timestamp, inclusive) and `limit` (default 20, maximum 50)
- **Output (success):** 200 · `{ "activities": Activity[] }`
- **Errors:** 400 (`since`, `limit`) · 401
- **Shared type:** `Activity`

Each item uses the `activity:new` event shape from `docs/realtime/events.md`.
The feed reads the latest saved version of each `Tracking` and `TitleRating`
row; it is not an event log. Tracking uses `updatedAt` as the action time,
ratings use their `updatedAt`, and IDs include the row ID and timestamp so
clients can deduplicate history against live events. A removed list item and a
removed rating no longer appear in this history.

```json
{
  "activities": [
    {
      "id": "tracking:42:2026-11-25T20:00:00.000Z",
      "actor": {
        "id": "11111111-1111-4111-8111-111111111111",
        "username": "maya",
        "name": "Maya",
        "image": null
      },
      "kind": "list",
      "movie": {
        "tmdbId": 27205,
        "title": "Inception",
        "posterPath": null
      },
      "status": "watching",
      "createdAt": "2026-11-25T20:00:00.000Z"
    }
  ]
}
```

---

## My stats

### `GET /api/me/stats`

My stats for a period (#62): movies and time watched, movies per week, top genres, my ratings and my streaks. Metric definitions: [`docs/product/stats.md`](../product/stats.md). Reads our database only, so it works when TMDB is down.

- **Type:** route handler
- **Name / path:** `GET /api/me/stats?range=&tz=`
- **Input:** optional `range`: `4w`, `3m` (default), `12m` or `all` · optional `tz`: IANA time zone (`Europe/Lisbon`). Without `tz`, the `juno_tz` cookie set by the `/stats` page, else UTC. An unknown time zone is counted in UTC (not an error). Any other parameter is a 400: the stats are always the session user's, never another user's.
- **Output (success):** 200 · `MyStats`
- **Errors:** 400 (`range`, `tz` longer than 64, unknown parameter) · 401
- **Shared type:** `MyStats`, `statsQuerySchema`
- **Ready on:** Sprint 5 (#62)

```json
{
  "range": "4w",
  "timeZone": "Europe/Lisbon",
  "from": "2026-11-16",
  "to": "2026-12-13",
  "moviesWatched": 6,
  "minutesWatched": 801,
  "moviesWithoutRuntime": 0,
  "perPeriod": {
    "unit": "week",
    "buckets": [
      { "start": "2026-11-16", "count": 1 },
      { "start": "2026-11-23", "count": 0 },
      { "start": "2026-11-30", "count": 2 },
      { "start": "2026-12-07", "count": 3 }
    ]
  },
  "genres": [{ "name": "Science Fiction", "count": 4 }, { "name": "Drama", "count": 3 }],
  "ratings": [
    { "value": 1, "count": 0 }, { "value": 2, "count": 0 }, { "value": 3, "count": 1 },
    { "value": 4, "count": 2 }, { "value": 5, "count": 3 }
  ],
  "averageRating": 4.3,
  "streak": { "current": 2, "longest": 3 }
}
```

`from`, `to` and every `start` are local dates in `timeZone`. `from` is `null` for `all`, which counts per month (`"unit": "month"`).

---

## Live updates

Adding or moving a movie and rating it are sent to the user's friends as `activity:new` events after the change is saved (`docs/realtime/events.md`). Removals produce no event. If the realtime service is down, the change is still saved (ADR-0003).

---

## Where each rule comes from

Most of this contract follows decisions already documented:

| Rule | Source |
|---|---|
| Catalog routes, parameters and valid values; 20 per page and the 500-page cap; the hidden sort rules; 19 genres; text search ignores filters | `docs/tmdb/using_tmdb.md` sections 5 and 6, TMDB proof of concept (#33) |
| Our parameter names (`genre`, `year`, `minRating`, `sort`) are translated to TMDB's (`with_genres`, `primary_release_year`, `vote_average.gte`, `sort_by`) in the backend only | `using_tmdb.md` section 6 |
| TMDB errors mapped to 404, 502 and 503; nothing internal in error bodies | `using_tmdb.md` section 11 |
| Image URLs built from `posterPath`, `backdropPath`, `profilePath` | `using_tmdb.md` section 10 |
| Lists never call TMDB; no `voteAverage` in lists | `using_tmdb.md` section 6 (rule 6), ER diagram (v1, change 4) |
| A movie is copied locally the first time it is added to a list; re-watches update `watchedAt` | ER diagram (notes, product rules) |
| Error format for fields | #154, D-2, #40 |
| Moving instead of 409; 201 and 200 | #48 (Tiago and Bruna, #154) |
| All lists grouped by status | #47 |
| TMDB's rating shown on Discover cards as text; a minimum rating filter on Explore; the backdrop, original title and directors on the movie page; list counts | Bruna, review of #161 (frontend screens, #154) |
| Removing a rating | `product_features.md`, #93 |
| JUNO users' average rating | Team decision at the idea stage (not yet in the product document; the Product Owner records the product rules there) |
| ISO dates, `title`, events after a change | `docs/realtime/events.md` (#153), ADR-0003 |
| Every route needs a session | #13, frontend decision D-11 (protected pages) |
| 503 instead of 500 when a list or rating change is cancelled at every attempt | Tiago, review of #217 (parallel requests) |

## Decided in this contract

Rules that no earlier document had decided. Those that change a teammate's work were agreed in the review of #160.

**Agreed with teammates:**
- Errors that belong to no field use the key `"_"`, e.g. `{ "errors": { "_": "You need to log in" } }` (Tiago owns the error format, D-2; Bruna shows the errors)
- Removing a movie through the wrong list answers 404 and removes nothing (Tiago: the Public API shares the service)
- You can only rate a movie you have watched (`watched`, `watching` or `dropped`): rating any other movie answers 409, and removing a movie from my lists or moving it to `to_be_watched` removes my rating (Bruna: product rule; Tiago: the Public API shares the service)

**About the shape of these routes only:**
- Every field is always present, with `null` when there is no value
- Search and Explore results carry my `myStatus` and `myRating`, read from our database (one query per page)
- `minRating` always adds at least 50 votes, like the sort orders
- An empty result is 200 with `"results": []`
- My lists: 20 per page; default order `updated` (last change first)
- `GET /api/me/lists` returns up to 12 movies per list (last change first) and the total of each list
- A `ListItem` has a `backdropPath`, so `Title` stores it (schema, #137)
- The movie page returns up to 10 actors
- `PUT .../rating` returns `{ tmdbId, value }`
- The wording of the error messages