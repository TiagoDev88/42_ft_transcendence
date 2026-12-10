# Public API routes

This is the contract for the **Public API** (module #15): the routes a user calls from their own tools (a script, `curl`, another app) with an **API key** instead of the website's session. Decisions: `docs/auth/decisions.md`, D-3 (#35). How to get, send and revoke a key: `docs/api/api_key_routes.md`.

This file covers the 3 GET routes (#47) and the 4 write routes (#48). It is the source of truth: the OpenAPI document and the Swagger page (#49, *Documentation page* below) describe the same routes, and a test fails when they drift apart.

The values in the examples are illustrative.

## Conventions

- **Every route needs an API key** in the `x-api-key` header. Without a valid key the answer is **401** and nothing is read or written. A session cookie is ignored: only the key counts.
- **The data is always the key owner's.** No user id ever appears in a URL, a query string or a body: a key only reads and changes its own owner's lists and ratings. A `userId` (or anything else) sent in a body is ignored.
- **Movies are identified by their TMDB id; lists by their status** (`to_be_watched`, `watching`, `watched`, `dropped`). Our internal ids never leave the backend.
- **Same services, names and shapes as the website** (`docs/api/web_routes.md`, D-3): camelCase, every field always present (`null` when there is no value), dates in ISO 8601, images as paths (`posterPath`), not URLs. The website and the Public API differ only in how the user is identified: session or key.
- **Lists come from our database only**, so they keep working when TMDB is down. **Movie details come from TMDB** through the website's movie service (`getMovieDetails`, #217), as on the movie page.
- **Writes send JSON** (`Content-Type: application/json`): anything else answers **415**, and a body that is not JSON answers **400**, as on the website.
- **Friends see the writes** in their live feed: adding or moving a movie and rating it send `activity:new` to the user's friends, as on the website (same services; `docs/realtime/events.md`). Removals send nothing.
- **Every response has `Cache-Control: no-store`**, errors included: it depends on whose key it is.
- **Rate limit** (D-3, #46): it lives inside `withApiKey`, so every route here gets it with no code of its own. 60 requests per minute per user, shared by all their keys. Over the limit the answer is **429** with a `Retry-After` header; the details and the `X-RateLimit-*` headers are in `api_key_routes.md`.

```bash
curl --cacert juno.pem -H "x-api-key: $JUNO_API_KEY" https://localhost:8443/api/lists/watching
```

## Errors

Same body as every route (D-2): `{ "errors": { "<field>": "<message>" } }`, with `"_"` for errors that belong to no field.

| Code | When | Example body |
|---|---|---|
| **400** | Invalid `status`, `page`, `tmdbId` or `value`, or a body that is not JSON | `{ "errors": { "status": "Unknown list" } }` |
| **401** | No key, or a wrong or revoked key | `{ "errors": { "_": "Invalid API key" } }` |
| **404** | The movie does not exist on TMDB; or it is not in that list (remove); or there is no rating to remove | `{ "errors": { "tmdbId": "Movie not found" } }` |
| **409** | Rating a movie that is in `to_be_watched` or in none of my lists | `{ "errors": { "tmdbId": "Rate a movie after watching it" } }` |
| **415** | A write without `Content-Type: application/json` | `{ "errors": { "_": "Unsupported media type" } }` |
| **429** | More than 60 requests this minute (#46) | see `api_key_routes.md` |
| **502** | TMDB failed (movie details, or adding a movie we do not store yet) | `{ "errors": { "_": "Catalog unavailable, try again" } }` |
| **503** | Too many requests to TMDB (as for 502), or the database stayed busy (writes) | `{ "errors": { "_": "Too many requests, try again later" } }` |
| **500** | A bug on our side | `{ "errors": { "_": "Something went wrong" } }` |

Errors never expose how the server works inside: no TMDB URL or token, database message, stack trace or key. 404, 502 and 503 are the website's TMDB errors (`web_routes.md`, *Errors*), built by the same `tmdbErrorResponse`. Any other failure answers 500 through the same `serverErrorResponse` as the website routes (which answers 503 to a busy database: the reads run no transaction, the writes do, and retry before giving up).

## Field rules

| Field | Rule | Error message |
|---|---|---|
| `status` (path) | One of `to_be_watched`, `watching`, `watched`, `dropped` (exact, lowercase) | `"Unknown list"` |
| `page` (query) | A whole number from 1 to 1000; default 1 | `"Must be a whole number from 1"` |
| `tmdbId` (path) | A whole number from 1 to 2147483647 (the database's `Int`), digits only | `"Invalid TMDB id"` |
| `tmdbId` (body of `POST /api/lists/{status}/movies`) | A JSON **number** from 1 to 2147483647 (`27205`, not `"27205"`), as on the website | `"Invalid TMDB id"` |
| `value` (body of `PUT .../rating`) | A whole number from 1 to 5 | `"Must be a whole number from 1 to 5"` |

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

## `POST /api/lists/{status}/movies`

Put a movie in one of my lists. A movie is in one list at most: if it is in another list, it is **moved** (no 409).

- **Type:** route handler
- **Name / path:** `POST /api/lists/{status}/movies`
- **Input:** `status` in the path · body `AddToListRequest`: `{ "tmdbId": 27205 }`
- **Output (success):** **201** when the movie was in none of my lists · **200** when it was moved from another list, or was already in this one (nothing changes) · `ListItem`
- **Errors:** 400 (`status`, `tmdbId`) · 401 · 404 (`tmdbId`: "Movie not found") · 415 · 429 · 502 · 503 (TMDB, only the first time a movie is stored; or a busy database)
- **Shared type:** `AddToListRequest`, `ListItem`
- **Ready on:** Sprint 3 (#48)

Same rules as the website's `POST /api/me/lists/{status}/movies` (`web_routes.md`): moving to `watched` sets `watchedAt`; moving to `to_be_watched` also removes my rating. Adding or moving sends `activity:new` to my friends.

```bash
curl --cacert juno.pem -X POST -H "x-api-key: $JUNO_API_KEY" -H "Content-Type: application/json" \
  -d '{"tmdbId": 27205}' https://localhost:8443/api/lists/watched/movies
```

## `DELETE /api/lists/{status}/movies/{tmdbId}`

Remove a movie from one of my lists, and my rating of it.

- **Type:** route handler
- **Name / path:** `DELETE /api/lists/{status}/movies/{tmdbId}`
- **Input:** `status` and `tmdbId` in the path
- **Output (success):** **204**, no body
- **Errors:** 400 (`status`, `tmdbId`) · 401 · 404 (`tmdbId`: "Movie not in this list") · 429 · 503 (busy database)
- **Ready on:** Sprint 3 (#48)

Through the wrong list (the movie is in `watching`, the path says `watched`) the answer is 404 and **nothing is removed**. Another user's movie is never found: 404. Our database only, so it works when TMDB is down. No live feed event.

## `PUT /api/movies/{tmdbId}/rating`

Set or change my rating of a movie.

- **Type:** route handler
- **Name / path:** `PUT /api/movies/{tmdbId}/rating`
- **Input:** `tmdbId` in the path · body `RateMovieRequest`: `{ "value": 4 }`
- **Output (success):** 200 · `MyRating`: `{ "tmdbId": 27205, "value": 4 }`
- **Errors:** 400 (`tmdbId`, `value`) · 401 · 409 (`tmdbId`: "Rate a movie after watching it") · 415 · 429 · 503 (busy database)
- **Shared type:** `RateMovieRequest`, `MyRating`
- **Ready on:** Sprint 3 (#48)

Only a movie in my `watching`, `watched` or `dropped` list can be rated (D-3, "List and rating rules"); in `to_be_watched` or in none of my lists: 409. Sends `activity:new` to my friends.

## `DELETE /api/movies/{tmdbId}/rating`

Remove my rating of a movie. The movie stays in its list.

- **Type:** route handler
- **Name / path:** `DELETE /api/movies/{tmdbId}/rating`
- **Input:** `tmdbId` in the path
- **Output (success):** **204**, no body
- **Errors:** 400 (`tmdbId`) · 401 · 404 (`tmdbId`: "No rating to remove") · 429 · 503 (busy database)
- **Ready on:** Sprint 3 (#48)

---

## Documentation page

The same routes as an **OpenAPI 3.1** document, shown by **Swagger UI** (#49, D-3 *Documentation*):

| Path | What |
|---|---|
| `GET /api/docs` | The Swagger UI page: every route, parameter, body, response and error, with examples. **Authorize** takes a key, then **Try it out** calls the real routes. |
| `GET /api/docs/openapi.json` | The OpenAPI document, for tools that read OpenAPI (Postman, code generators...). |

```bash
curl --cacert juno.pem https://localhost:8443/api/docs/openapi.json
```

- **No key and no session needed**: the page only describes the API, as this file does, and has no user data. A developer can read it before they have an account. The API routes themselves still need a key.
- **Works offline.** Swagger UI comes from the `swagger-ui-dist` npm package (exact version in `apps/web/package.json`) and is served by our app under `/api/docs/`. The page loads nothing from the internet: Swagger UI's validator badge (`validator.swagger.io`) is off.
- **A key typed in Authorize** stays in the page's memory only (not in `localStorage`) and is sent only to our own routes.
- **The page's own `Content-Security-Policy`** allows scripts from our origin only (`script-src 'self'`, no inline script) and requests to our origin only (`connect-src 'self'`). nginx adds its usual security headers on top.
- `?url=` in the address cannot make the page load another document (`queryConfigEnabled: false`).
- Any other name under `/api/docs/` is 404: the files come from a fixed list, so a path never reaches the disk.
- The website's API keys page (`/settings/api-keys`) links to `/api/docs` (frontend), and the page's description links back to it, to create a key.

## Shared types

Exported from `@juno/shared`:

| Type / schema | File | Used by |
|---|---|---|
| `AllLists` | `public-api.ts` | `GET /api/lists` |
| `ListItem`, `listStatusSchema`, `listPageSchema` | `lists.ts` | the list routes, as on the website |
| `MovieDetails` | `movies.ts` | `GET /api/movies/{tmdbId}`, as on the website |
| `AddToListRequest`, `RateMovieRequest`, `MyRating`, `ratingValueSchema` | `lists.ts` | the writes, as on the website |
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
| Move between lists (no 409), wrong list 404, rate only after watching, `to_be_watched` removes the rating | D-3 "List and rating rules" · Tiago and Bruna in #154 |
| `tmdbId` in a body is a JSON number, as on the website | Tiago, 2026-12-09 (#48) |
| JSON-only writes (415) | `readJsonBody`, auth D-2 |
| Error format | Auth D-2, #40 |

## Implementation

- Routes: `apps/web/src/app/api/lists/route.ts` and `lists/[status]/route.ts`, `movies/[tmdbId]/route.ts`, `lists/[status]/movies/route.ts` (POST), `lists/[status]/movies/[tmdbId]/route.ts` (DELETE) and `movies/[tmdbId]/rating/route.ts` (PUT, DELETE), each one `withApiKey(handler)`.
- Handlers: `apps/web/src/lib/api/public-api.ts`. Queries: `getAllLists` and `getListPage` in `list-items.ts` (`getListPage` is the same page query as another user's profile, #43); the movie comes from `getMovieDetails` in `lib/services/movie-page.ts` (#217); the writes call `addToList`, `removeFromList` (`lib/services/lists.ts`), `rateMovie` and `removeRating` (`lib/services/ratings.ts`), the website's services (#217).
- Tests: `apps/web/test/public-api.test.ts` (no database) and `scripts/smoke/public-api.sh` (four real users against the running stack: reads with A and B, writes with C and D, parallel requests included).
- Documentation (#49): the OpenAPI document is `apps/web/src/lib/api/openapi.ts` (a TypeScript object, so the shared headers are written once and the list names and the limit come from the code); the page and its files are served by `lib/api/api-docs.ts` through `app/api/docs/route.ts` and `app/api/docs/[file]/route.ts`. `apps/web/test/openapi.test.ts` checks that every route, method and status of this file is in the document (and nothing else but 500), that each documented route has a route file wrapped in `withApiKey`, that every `$ref` exists, and that the 401 examples are the messages `withApiKey` sends. **Change this file and `openapi.ts` together.**
