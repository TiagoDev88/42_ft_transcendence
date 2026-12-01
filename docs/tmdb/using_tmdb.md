# Using TMDB in JUNO

How JUNO uses The Movie Database (TMDB) as its external catalog: account and token, where the token lives, which endpoints we call, how the backend protects itself, what the terms of use require, how we stay under the rate limit, and how we cache.

> **Status:** draft for team review (issue #33). **JUNO tracks movies only** (team decision, 2026-11-14). Facts taken from TMDB's official pages are linked in [Sources](#14-sources). Facts marked ✅ were confirmed by the experiments in `docs/tmdb/poc/experiments.ts` on 2026-11-14.
>
> For the concepts behind this page (HTTP, HTTPS, tokens, rate limits, caching), see `docs/tmdb/api_101.md`. The database design is in `docs/database/er_diagram_mvp.md`.

---

## 1. The rule in one sentence

> **TMDB owns the catalog; JUNO owns the user.** We search TMDB live, we store locally only the movies a user touches, and `tmdbId` is the bridge. Every call to TMDB goes through our backend, except images, which are public.

| Need | Where it runs |
|---|---|
| Search and explore the **whole catalog** | TMDB, live, through our backend (short cache) |
| Movie page (overview, cast) | TMDB, live, through our backend |
| Reading lists, ratings, feed, stats (website and Public API) | Our database only |
| Filter **my lists** by genre | Our database only (`TitleGenre`) |
| Local copy of `Title` and its genres | Created or refreshed (upsert) when a user adds a movie to a list or rates it |
| Posters | Browser loads them directly from TMDB's image CDN |

---

## 2. Create the account and get the token

Only one token is needed for the project. Each developer may create their own for local work.

1. Create an account at <https://www.themoviedb.org/signup>. **Use a computer:** TMDB warns that the API sign-up is not optimized for mobile.
2. Open **Settings → API**: <https://www.themoviedb.org/settings/api>.
3. Request an API key. Choose non-commercial use and describe JUNO as a school project. Accept the terms of use.
4. The page now shows two credentials with the same access. Copy the **API Read Access Token**: the long one that starts with `eyJ`.

| Credential | How it is sent | Do we use it? |
|---|---|---|
| API Key (short) | Query string: `?api_key=...` | **No.** It would end up in URLs and logs |
| **API Read Access Token** (long) | Header: `Authorization: Bearer ...` | **Yes.** TMDB calls it the default method |

---

## 3. Where the token lives

The token is a secret. It never goes into code, commits, issues, screenshots or chat messages.

**`.env`** (git-ignored, one per machine):

```bash
TMDB_READ_ACCESS_TOKEN=eyJ...
```

**`.env.example`** (committed, no real value). Owned by the Infra epic; ask for the line to be added:

```bash
# TMDB API Read Access Token (Settings → API on themoviedb.org). Server-side only.
TMDB_READ_ACCESS_TOKEN=
```

Rules:

- **Server-side only.** Read it with `process.env.TMDB_READ_ACCESS_TOKEN` in route handlers or server code.
- **Never prefix it with `NEXT_PUBLIC_`.** In Next.js, any variable with that prefix is bundled into the browser JavaScript, where anyone can read it.
- **Never log it.** Do not log full request headers. Log the path (`/movie/27205`), not the URL with its parameters.
- **If it leaks** (committed, pasted, shown on screen): regenerate it in **Settings → API**, update `.env` everywhere, and tell the team. Deleting the commit is not enough, because someone may already have a copy.

To run a script outside Docker with the variables from `.env`:

```bash
node --env-file=.env docs/tmdb/poc/experiments.ts config
```

---

## 4. Making a request

- Base URL: `https://api.themoviedb.org/3`. Always use **HTTPS**: with `http://`, the token would travel in plain text.
- Headers: `Authorization: Bearer <token>` and `Accept: application/json`.
- Always send `language=en-US` (see [section 6](#6-hardening-the-backend)).
- TMDB answers errors with JSON `{ "status_code": ..., "status_message": ... }`.

```bash
curl --request GET \
     --url 'https://api.themoviedb.org/3/search/movie?query=inception&language=en-US' \
     --header "Authorization: Bearer $TMDB_READ_ACCESS_TOKEN" \
     --header 'accept: application/json'
```

The minimal client is in `docs/tmdb/poc/tmdb.ts` (`tmdbGet`). It sends the token in the header, throws a `TmdbError` with the HTTP status, and never includes the token in error messages.

---

## 5. Endpoints we use

Out of hundreds of TMDB endpoints, JUNO needs five. All are `GET`, and all are public catalog data.

| # | JUNO feature | TMDB endpoint | Reference page |
|---|---|---|---|
| 1 | Search movies by name | `GET /search/movie` | Search → Movie |
| 2 | Explore: filter, sort, paginate | `GET /discover/movie` | Discover → Movie |
| 3 | Genre names and ids (filter options, the `Genre` table) | `GET /genre/movie/list` | Genres → Movie List |
| 4 | Movie page | `GET /movie/{id}?append_to_response=credits` | Movies → Details |
| 5 | Image base URL and sizes | `GET /configuration` | Configuration → Details |

### Our backend routes that call TMDB

The frontend never calls TMDB. It calls our routes, which validate the input, call TMDB and convert the answer to our own format. The full contract of these routes (responses, errors, shared types) is in `docs/api/web_routes.md` (#160):

| Our route | Accepted parameters | TMDB endpoint | Cache |
|---|---|---|---|
| `GET /api/catalog/search` | `q` (required), `page` | 1 | Minutes |
| `GET /api/catalog/explore` | `genre`, `year`, `minRating`, `sort`, `page` (all optional) | 2 | Minutes |
| `GET /api/catalog/genres` | none | 3 | Days |
| `GET /api/catalog/movies/{tmdbId}` | none | 4 | Hours |

Routes that change user data (lists, ratings) call TMDB **only the first time** a user interacts with a movie, to create the local copy. Routes that read user data **never** call TMDB.

### Two pages: Search by name and Explore

✅ Confirmed by the PoC (scenario `search`):
- `/search/movie` takes text and a year, but **ignores genre filters and sorting**. Results come ordered by relevance.
- `/discover/movie` takes genre, year and sorting, but **ignores text**.
- Filtering `search` results ourselves gives pages of irregular size (in the test, pages of 20 kept 10, 15 and 14 results).

So JUNO keeps them apart:

| Page | TMDB endpoint | User input |
|---|---|---|
| **Search by name** | `/search/movie` | Text, page |
| **Explore** | `/discover/movie` | Genre, year, minimum rating, sort order, page |

Explore covers the Advanced search module: **filters** (genre, year, minimum rating), **sorting** (three orders) and **pagination**.

### Sort orders for Explore

✅ Values chosen from the PoC (scenario `sorts`, Comedy):

| Our `sort` | TMDB `sort_by` | Extra parameters the backend always adds | What the PoC showed without them |
|---|---|---|---|
| `recent` | `primary_release_date.desc` | `primary_release_date.lte=<today>`, `vote_count.gte=50` | Announced films dated 2028–2035, with 0 votes |
| `popular` (default) | `popularity.desc` | None | Already shows current films. TMDB has no "most watched" data; `popularity` is TMDB's own metric, so the label is "most popular" |
| `top` | `vote_average.desc` | `vote_count.gte=1000` | Films rated 10 with 1 vote. With 200 votes, recent films with ~200 votes still ranked above *Parasite*; with 1000, the list is stable classics |

The user never sees these extra parameters: the frontend sends only `sort=recent`.

### Pagination

✅ Confirmed:
- 20 results per page, fixed by TMDB.
- The highest page TMDB accepts is **500**. Page 501 returns `400 Invalid page`, even when `total_pages` reports more (1001 in the test). The UI shows at most 500 pages, and the backend rejects `page > 500`.

### Movie fields → our `Title`

✅ Confirmed (scenario `details`, movie 27205 and the 10 newest movies):

Our columns use camelCase; TMDB's fields keep TMDB's own names (snake_case), because that is what the API returns.

| `Title` column (ours) | TMDB field | Empty value seen in the PoC | Stored as |
|---|---|---|---|
| `tmdbId` | `id` | | |
| `title` | `title` | | |
| `posterPath` | `poster_path` | `null` (3 of 10) | `null` |
| `backdropPath` | `backdrop_path` | | `null` |
| `releaseDate` | `release_date` | `""` possible | `null` |
| `runtimeMinutes` | `runtime` | **`0`** (9 of 10) | `null` |
| genres (`TitleGenre`) | `genres[].id` | `[]` (4 of 10) | No rows |

Not stored, fetched when the movie page is shown: `overview`, `credits` (cast), `vote_average`.

### What we do not use: the Account endpoints

TMDB has `Add To Watchlist`, `Add Favorite`, `Rated Movies` and similar endpoints. We do not use them:

- They act on **one TMDB account**: ours. All JUNO users would share a single watchlist.
- Using them per user would require every JUNO user to have a TMDB account.
- TMDB's model does not fit ours: no *watching* or *dropped* lists.
- The data would live at TMDB, not in our database. That breaks the ORM module, "search my lists", stats, the live feed and the Public API, and makes users' lists depend on TMDB being up.

---

## 6. Hardening the backend

Six small rules. Together they keep TMDB's silent behaviors from reaching users.

| # | Rule | Protects against |
|---|---|---|
| 1 | **One TMDB client, on the server only.** Every call goes through it. The token never leaves the backend | Token leaks |
| 2 | **Validate every parameter against a whitelist**, then build the TMDB request ourselves (details below). Anything else → **400** with a short message | Filters silently ignored by TMDB; page 501 |
| 3 | **Map TMDB errors to our own** ([section 11](#11-errors-and-graceful-degradation)) and log them, without the token | Confusing errors; a TMDB 401 looking like "you are not logged in" |
| 4 | **Timeout on every TMDB call** (e.g. 5 s, with `AbortSignal.timeout`) | A page hanging while TMDB is slow |
| 5 | **Normalize on upsert** (`0`, `""` → `null`) and **always send `language=en-US`** | Wrong stats; empty overviews (PoC: a missing `pt-PT` translation returns `""`, not the English text) |
| 6 | **Users' lists come from our database only** | TMDB being down breaking profiles and lists |

### Why rule 2 matters

✅ Confirmed: **TMDB ignores unknown parameters silently.** A misspelled filter (`genre=35` instead of `with_genres=35`) returns unfiltered results with no error. So:

- The frontend speaks **our** contract (`genre`, `year`, `sort=recent`). TMDB names (`with_genres`, `sort_by`) are written in **one place only**, in the backend.
- Our routes are public URLs: anyone can call them with `curl` or by editing the URL, and the Public API is called by programs. So the backend validates even though the UI only offers valid options. **Frontend = comfort; backend = protection.**
- A test per rule catches a typo in our own code, which TMDB would not report. Example: ask for comedies and check that every result has `35` in `genre_ids`.

| Parameter | Valid values | Missing |
|---|---|---|
| `q` | Text, trimmed, 1 to 100 characters | 400 |
| `genre` | An id from TMDB's movie genre list (cached) | No genre filter |
| `year` | Integer from 1900 to the current year | No year filter |
| `minRating` | Number from 0 to 10. Sent as `vote_average.gte`, always with `vote_count.gte=50` (a movie rated 10 by one voter does not pass) | No rating filter |
| `sort` | `recent`, `popular`, `top` | `popular` |
| `page` | Integer from 1 to 500 | 1 |

Example of the 400 answer, in the app's error format (#154, `docs/api/web_routes.md`):

```json
{ "errors": { "sort": "Must be one of: recent, popular, top" } }
```

The key is the parameter's name in **our** contract (`sort`), never TMDB's (`sort_by`). The message lists the allowed values, so the client knows how to fix the request.

The message says **what** the client did wrong, never **how** the server works inside (no TMDB URL, no token, no stack trace).

---

## 7. Terms of use: what we must do

Summary of the [API Terms of Use](https://www.themoviedb.org/api-terms-of-use) and the [FAQ](https://developer.themoviedb.org/docs/faq). Read the originals before the evaluation.

| Rule | What JUNO does |
|---|---|
| **Non-commercial use only** (section 2). Commercial use needs a separate agreement | JUNO is a school project: no ads, no payments |
| **Use the TMDB logo** to identify our use of TMDB (section 3). It must be **less prominent** than our own logo and must not suggest endorsement | Official logo (SVG from the [logos page](https://www.themoviedb.org/about/logos-attribution)) in the footer and on an About/Credits page |
| **Display the notice** (section 3) | Text, following the terms: *"This product uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB."* (The FAQ shows a shorter version; the terms are the binding text.) |
| **Do not cache any TMDB data for more than 6 months** (section 1.C) | Every local copy is refreshed before it is 6 months old (section 9) |
| **No derivatives** of the API or its content (section 1.C) | We do not import or redistribute the catalog. We store only movies that users interact with |
| **No machine learning or AI training** with TMDB content (sections 1.C and 2.A) | Not applicable to JUNO. Do not feed TMDB data to such tools |
| **Delete all TMDB content when the license ends** (section 1.D) | After the project: drop the database volume |

The footer is already on every page because of the Privacy Policy and Terms of Service links, so the logo and the notice go there. The notice can also go on the About page.

---

## 8. Rate limit: do not flood TMDB

From the [rate limiting page](https://developer.themoviedb.org/docs/rate-limiting): the limit is *"somewhere in the 40 requests per second range"*. It *"could change at any time"*. Going over it returns **HTTP 429**, which we must respect.

**Every JUNO user shares our single token.** For TMDB, all of JUNO is one client. TMDB does not document whether the limit is per token or per IP.

### Where too many requests come from

1. **Search-as-you-type:** one request per key press.
2. **Seed scripts and the multi-user test:** many movies at once.
3. **Several developers on the same network**, such as the school network.

### Rules for the team

| Rule | Who |
|---|---|
| **Debounce search input:** wait ~300 ms after the last key before calling the API | Frontend |
| **Never call TMDB to read user data.** Lists, stats and the feed use the database only | Everyone |
| **Cache catalog responses** (section 9) | Backend |
| **Bundle sub-requests** with `append_to_response`: one request for a movie and its credits | Backend |
| **On 429, do not retry in a loop.** Answer 503 "try again later"; use `Retry-After` if a retry is ever added | Backend |
| **Limit concurrency in scripts:** a seed imports a few movies at a time, never hundreds in parallel | Whoever writes the seed |
| **Count TMDB calls** in Prometheus: total, errors, 429s, latency | Infra (monitoring module) |

The PoC did not trigger a 429 on purpose: that would mean abusing the API.

---

## 9. Caching

Three layers, from the closest to the user to the farthest:

| Layer | What | Who controls it |
|---|---|---|
| Browser | Posters, through the CDN's `Cache-Control` header | TMDB |
| Backend | Short-lived copies of catalog responses (search, explore, movie pages, genres) | Us |
| Database | `Title` and its genres: the minimal local copy | Us |

### How long each kind of data may be reused

| Data | Changes… | Backend cache | Database refresh |
|---|---|---|---|
| Genre list, image configuration | Almost never | Days | When seeding; re-check monthly |
| Search and explore results | Constantly (✅ PoC: a vote count changed between two calls a few milliseconds apart) | Minutes | Not stored |
| Movie details | Rarely | Hours | When older than 30 days and a user opens it |
| **Anything from TMDB** | | | **Hard limit: 6 months (terms of use)** |

The 30-day value is a proposal, not a rule from TMDB.

`Title.lastSyncedAt` records when the local copy was made. Refreshing updates only the fields copied from TMDB. User data (lists, ratings) is never touched, because **user data is not a cache: it is the source of truth**.

**Refresh on demand only** (decided 2026-11-14): when someone opens a movie whose `lastSyncedAt` is older than 30 days. There is no periodic job: JUNO runs for about 6 weeks and the database is dropped after the evaluation (section 7), so no copy reaches the 6-month limit. If JUNO ever runs for months, add a job that refreshes the oldest `lastSyncedAt` first. Deleting old copies is not an option, because users' `Tracking` rows point to them.

**Movie removed from TMDB** (a refresh returns **404**): keep the local copy unchanged. Users' lists keep showing it; its movie page shows "Movie not found".

---

## 10. Images

- Get `secure_base_url` and the sizes from `GET /configuration`, and cache the result for days. ✅ PoC: `https://image.tmdb.org/t/p/`.
- URL = `secure_base_url` + size + `poster_path`, e.g. `https://image.tmdb.org/t/p/w342/abc.jpg`.
- Pick the smallest size that fits: `w92`/`w154` for thumbnails, `w185`/`w342` for grids, `w500`/`w780` for movie pages. Avoid `original`.
- Store **only the path** in the database (`Title.posterPath`, copied from TMDB's `poster_path`), never the file or the full URL.
- **`poster_path` can be `null`** (✅ PoC: 3 of the 10 newest movies). Show our own placeholder image. Requesting `.../w342null` gives a 404 and a console error, and the subject requires a clean Chrome console.
- Always `https://`. An `http://` image on an HTTPS page is mixed content, and the browser warns or blocks it.
- Next.js `<Image>` needs `image.tmdb.org` allowed in `next.config` (`images.remotePatterns`).
- No token is needed: the browser loads images straight from the CDN.

Avatars are different: they belong to our users, so we store them ourselves (Identity & Security epic).

---

## 11. Errors and graceful degradation

✅ Shapes confirmed by the PoC (scenario `errors`).

| TMDB answer | Meaning | Our route answers | Log |
|---|---|---|---|
| 404 `Invalid id: The pre-requisite id is invalid or not found.` | The movie does not exist | **404** "Movie not found" | No |
| 401 `Invalid API key: You must be granted a valid key.` | **Our** token is missing or invalid: not the user's fault | **502** generic error | Yes (check `.env`) |
| 429 | Too many requests | **503** "try again later" | Yes |
| 5xx, timeout, no network | TMDB or the network is down | **502** "catalog unavailable" | Yes |
| (none: our own validation) | Invalid parameter from the client | **400** with a short message | No |

Never pass TMDB's 401 to the user: for a browser, a 401 means "you are not logged in".

If TMDB is down, users can still see their lists, ratings, stats, friends, chat and feed. Only search, explore and pages of movies not yet stored stop working.

---

## 12. Database impact

See `docs/database/er_diagram_mvp.md`. In short:
- Movies only: no tables for series or episodes, and no `Title.type` column.
- `Title.tmdbId` is unique on its own.
- Fields TMDB may leave empty are nullable: `posterPath`, `backdropPath`, `releaseDate`, `runtimeMinutes` (TMDB's `0` is stored as `null`).
- TMDB's `vote_average` is not stored: sorting by rating runs on TMDB.
- `Genre` and `TitleGenre` store each movie's genres: genre is the one filter on users' own lists.

---

## 13. PoC results

All checks ran against the real API on 2026-11-14.

| Check | Scenario | Result |
|---|---|---|
| `search` ignores genre and sort; `discover` ignores text | `search` | ✅ Confirmed |
| Unknown parameters | `search` | ✅ Ignored silently: the backend must validate |
| Results per page, page limit | `search` | ✅ 20 per page, max page 500 |
| Movie genre list | `config` | ✅ 19 genres |
| Latency | all | ✅ ~70–170 ms per request |
| `vote_count.gte` values for the sort orders | `sorts` | ✅ `recent`: 50 (plus date ≤ today); `top`: 1000 |
| Movie fields fill `Title`; empty values | `details` | ✅ Fills every column. Unknown runtime comes as `0`; poster and genres can be empty |
| Missing translation | `details` | ✅ Title falls back to the original; overview comes empty → `en-US` fixed |
| What 401 and 404 look like | `errors` | ✅ See section 11 |
| 429 response | | Not tested on purpose. Rule documented in section 8 |

---

## 14. Sources

- API reference: <https://developer.themoviedb.org/reference/intro/getting-started>
- Getting started: <https://developer.themoviedb.org/docs/getting-started>
- Authentication: <https://developer.themoviedb.org/docs/authentication-application>
- Rate limiting: <https://developer.themoviedb.org/docs/rate-limiting>
- Append to response: <https://developer.themoviedb.org/docs/append-to-response>
- Image basics: <https://developer.themoviedb.org/docs/image-basics>
- FAQ: <https://developer.themoviedb.org/docs/faq>
- API Terms of Use: <https://www.themoviedb.org/api-terms-of-use>
- Logos and attribution: <https://www.themoviedb.org/about/logos-attribution>
