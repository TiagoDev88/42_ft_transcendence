# Public API routes

This is the contract for the **Public API** (module #15): the routes a user calls from their own tools (a script, `curl`, another app) with an **API key** instead of the website's session. Decisions: `docs/auth/decisions.md`, D-3 (#35). How to get, send and revoke a key: `docs/api/api_key_routes.md`.

This file covers the GET routes (#47). The POST, PUT and DELETE routes come with #48, and the OpenAPI file and Swagger page (#49) are built from this contract.

The values in the examples are illustrative.

## Conventions

- **Every route needs an API key** in the `x-api-key` header. Without a valid key the answer is **401** and nothing is read. A session cookie is ignored: only the key counts.
- **The data is always the key owner's.** No user id ever appears in a URL, a query string or a body: a key only reads its own owner's lists and ratings.
- **Movies are identified by their TMDB id; lists by their status** (`to_be_watched`, `watching`, `watched`, `dropped`). Our internal ids never leave the backend.
- **Same services, names and shapes as the website** (`docs/api/web_routes.md`, D-3): camelCase, every field always present (`null` when there is no value), dates in ISO 8601, images as paths (`posterPath`), not URLs. The website and the Public API differ only in how the user is identified: session or key.
- **Lists come from our database only**, so they keep working when TMDB is down. **Movie details come from TMDB** through the website's movie service (`getMovieDetails`, #217), as on the movie page.
- **Every response has `Cache-Control: no-store`**, errors included: it depends on whose key it is.
- **Rate limit** (D-3, #46): it lives inside `withApiKey`, so every route here gets it with no code of its own. 60 requests per minute per user, shared by all their keys. Over the limit the answer is **429** with a `Retry-After` header; the details and the `X-RateLimit-*` headers are in `api_key_routes.md`.

```bash
curl --cacert juno.pem -H "x-api-key: $JUNO_API_KEY" https://localhost:8443/api/lists/watching
```

## Errors

Same body as every route (D-2): `{ "errors": { "<field>": "<message>" } }`, with `"_"` for errors that belong to no field.

| Code | When | Example body |
|---|---|---|
| **400** | Invalid `status`, `page` or `tmdbId` | `{ "errors": { "status": "Unknown list" } }` |
| **401** | No key, or a wrong or revoked key | `{ "errors": { "_": "Invalid API key" } }` |
| **404** | The movie does not exist on TMDB | `{ "errors": { "tmdbId": "Movie not found" } }` |
| **429** | More than 60 requests this minute (#46) | see `api_key_routes.md` |
| **502** | TMDB failed (movie details only) | `{ "errors": { "_": "Catalog unavailable, try again" } }` |
| **503** | Too many requests to TMDB (movie details only) | `{ "errors": { "_": "Too many requests, try again later" } }` |
| **500** | A bug on our side | `{ "errors": { "_": "Something went wrong" } }` |

Errors never expose how the server works inside: no TMDB URL or token, database message, stack trace or key. 404, 502 and 503 are the website's TMDB errors (`web_routes.md`, *Errors*), built by the same `tmdbErrorResponse`. Any other failure answers 500 through the same `serverErrorResponse` as the website routes (which answers 503 to a busy database: none of these read routes runs a transaction, the write routes of #48 do).

## Field rules

| Field | Rule | Error message |
|---|---|---|
| `status` (path) | One of `to_be_watched`, `watching`, `watched`, `dropped` (exact, lowercase) | `"Unknown list"` |
| `page` (query) | A whole number from 1 to 1000; default 1 | `"Must be a whole number from 1"` |
| `tmdbId` (path) | A whole number from 1 to 2147483647 (the database's `Int`), digits only | `"Invalid TMDB id"` |

A `tmdbId` that is too big answers **400**, not 500: it is checked before any query or TMDB call.

---

## `GET /api/lists`

Every movie of my four lists, grouped by status.

- **Type:** route handler
- **Name / path:** `GET /api/lists`
- **Input:** none
- **Output (success):** 200 · `AllLists`: **every** movie of each list (not paginated), last change first. The four keys are always present; an empty list is `[]`.
- **Errors:** 401 · 429
- **Shared type:** `AllLists`, `ListItem`
- **Ready on:** Sprint 3 (#47)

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
        "updatedAt": "2026-12-07T14:03:00.000Z",
        "myRating": 4
      }
    ],
    "watched": [],
    "dropped": []
  }
}
```

- The website's `GET /api/me/lists` returns only the latest 12 movies of each list (it feeds one screen). A script wants all its data, so this route returns the whole lists (D-3).
- `ListItem` is the same type as on the website. `myRating` is my rating (1 to 5), `null` when I have not rated the movie.

## `GET /api/lists/{status}`

One of my lists, 20 movies per page.

- **Type:** route handler
- **Name / path:** `GET /api/lists/{status}?page=`
- **Input:** `status` in the path · `page` (optional, default 1)
- **Output (success):** 200 · `Paginated<ListItem>`, last change first
- **Errors:** 400 (`status`, `page`) · 401 · 429
- **Shared type:** `Paginated<ListItem>`
- **Ready on:** Sprint 3 (#47)

```json
{
  "page": 1,
  "totalPages": 1,
  "totalResults": 1,
  "results": [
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
      "updatedAt": "2026-12-07T14:03:00.000Z",
      "myRating": 4
    }
  ]
}
```

- Pagination works as on the website (`web_routes.md`, *Pagination*): an empty list is 200 with `"results": []` and `"totalPages": 0`; a page after the last one is 200 with `"results": []`.
- A wrong `status` and a wrong `page` in the same request give both errors.

## `GET /api/movies/{tmdbId}`

A movie, with my status and my rating: the same data as the website's movie page.

- **Type:** route handler
- **Name / path:** `GET /api/movies/{tmdbId}`
- **Input:** `tmdbId` in the path
- **Output (success):** 200 · `MovieDetails`, exactly as `GET /api/catalog/movies/{tmdbId}` on the website (`web_routes.md`), with `myStatus` and `myRating` of the key's owner
- **Errors:** 400 (`tmdbId`) · 401 · 404 (`tmdbId`: "Movie not found") · 429 · 502 · 503
- **Shared type:** `MovieDetails`
- **Ready on:** Sprint 3 (#47). It calls the website's movie service (`getMovieDetails`, #217) with the key owner's `userId` instead of a second TMDB client (D-3: the website and the Public API share the same services).

The example and the meaning of each field (`junoRating`, `myStatus`, `directors`, `cast`...) are in `web_routes.md`, `GET /api/catalog/movies/{tmdbId}`.

---

## Shared types

Exported from `@juno/shared`:

| Type / schema | File | Used by |
|---|---|---|
| `AllLists` | `public-api.ts` | `GET /api/lists` |
| `ListItem`, `listStatusSchema`, `listPageSchema` | `lists.ts` | the list routes, as on the website |
| `MovieDetails` | `movies.ts` | `GET /api/movies/{tmdbId}`, as on the website |
| `Paginated<T>`, `ApiErrors` | `http.ts` | every route |

## Where each rule comes from

| Rule | Source |
|---|---|
| Key in `x-api-key`, 401, only the owner's data, cookie ignored | Auth D-3, #35 · #45 |
| Movies by TMDB id, lists by status | Gabriela and Tiago in #35 |
| The website and the Public API share the same services | Tiago and Gabriela in #35 · D-3 |
| `GET /api/lists` returns every movie, grouped by status | Bruna in #154 · D-3 (#163) |
| Same `ListItem`, `MovieDetails`, pagination and TMDB errors as the website | `web_routes.md` (#161) |
| `tmdbId` checked as int32, 400 before any query | #47, as `apiKeyIdSchema` in #44 |
| Error format | Auth D-2, #40 |

## Implementation

- Routes: `apps/web/src/app/api/lists/route.ts` and `lists/[status]/route.ts`, and `movies/[tmdbId]/route.ts`, each one `withApiKey(handler)`.
- Handlers: `apps/web/src/lib/api/public-api.ts`. Queries: `getAllLists` and `getListPage` in `list-items.ts` (`getListPage` is the same page query as another user's profile, #43); the movie comes from `getMovieDetails` in `lib/services/movie-page.ts` (#217).
- Tests: `apps/web/test/public-api.test.ts` (no database) and `scripts/smoke/public-api.sh` (two real users against the running stack).
