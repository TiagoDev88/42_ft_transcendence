# Personal stats: metric definitions

The `/stats` page and `GET /api/me/stats` (bonus module *User activity analytics and insights dashboard*, #62). Owner: Gabriel. Product scope: [`product_features.md`](product_features.md) 4.5 and [`scope-decisions.md`](scope-decisions.md) (movies only, P-1).

Code: `apps/web/src/lib/services/stats.ts` (SQL), `apps/web/src/lib/stats/dates.ts` (calendar), `apps/web/src/app/(app)/stats/`. Contract: `MyStats` in `packages/shared/src/stats.ts`, route in [`docs/api/web_routes.md`](../api/web_routes.md) "My stats".

## What counts as "watched"

A movie counts when it is **in Watched now** and has a `watchedAt`. It is counted **once**, on the day of its **last** watch:

- `tracking.watchedAt` is set when a movie goes to Watched, and again on a re-watch (the old date is replaced). There is no watch history, so a re-watch moves the movie to the new week; it never counts twice.
- A movie moved from Watched to another list (Dropped, for example) keeps its `watchedAt` in the database but **stops counting**, like in the Overview's "Movies watched".

## Metrics

| Metric | Definition | Period |
|---|---|---|
| Movies watched | Number of watched movies whose last watch is in the period | Range |
| Per week | Movies watched ÷ weeks in the period (4w, 3m, 12m only) | Range |
| Time watched | Sum of `title.runtimeMinutes` of those movies. A movie without runtime (TMDB has none) adds 0 and is counted in "without runtime" | Range |
| Movies per week / month | One column per week (Monday to Sunday) for 4w, 3m and 12m; per month for "All time" (from the first month with a movie). Empty periods show 0 | Range |
| Top genres | Watched movies per genre, at most 8, most watched first, ties by name. A movie with two genres counts once in each | Range |
| My ratings | My ratings per star (1 to 5) **given or changed** in the period (`title_rating.updatedAt`), and their average with one decimal. Ratings are not limited to Watched: a movie being watched or dropped can be rated | Range |
| Current streak | Consecutive days, ending **today or yesterday**, with at least one movie watched. Yesterday still counts: today is not over | All time |
| Longest streak | The longest run of consecutive days with at least one movie watched | All time |

## Periods

`?range=` in the URL. Each range is whole weeks, this week included:

| Range | Label | From |
|---|---|---|
| `4w` | 4 weeks | Monday of this week, minus 3 weeks |
| `3m` (default) | 3 months | Monday of this week, minus 12 weeks (13 weeks) |
| `12m` | 12 months | Monday of this week, minus 51 weeks (52 weeks) |
| `all` | All time | No limit; counted per month |

## Time zone

Days and weeks are counted in the **user's time zone**. The page sets a `juno_tz` cookie with the browser's IANA name (`Intl.DateTimeFormat().resolvedOptions().timeZone`) and reloads once; API clients send `?tz=`. The server accepts only valid IANA names (`lib/timezone.ts`) and falls back to UTC; the response says which zone was used (`timeZone`). Columns hold UTC (`timestamp(3)`), so SQL converts with `(col AT TIME ZONE 'UTC') AT TIME ZONE $tz`.

Example: a movie watched on Sunday at 22:30 UTC is in that week in Lisbon (winter), and in the next week in Tokyo (Monday 07:30).

## Security and performance

- **Only my own stats.** The user comes from the session. The route takes no user id: an unknown parameter such as `?userId=` is a 400, and there is no per-user stats route (IDOR, issue #62).
- **Aggregated in PostgreSQL** (`count`, `sum`, `group by`, one query per block, in parallel). Only aggregates come back: at most one row per week, genre, star or day with a watch.
- **Bound parameters only.** The time zone, the dates and the user id are `$1, $2...` in raw SQL (`Prisma.sql`), never part of the query text. Raw SQL is needed because Prisma's `groupBy` cannot group by an expression (the week of a date in a time zone).
- No new index: every query starts from `tracking.userId` (index `userId, status, updatedAt`), and one user has at most a few thousand rows.

## Limits

- No re-watch history (see above). Adding it means a `watch` table (one row per watch), a schema change.
- Yearly goal (`product_features.md` 4.5) is not built: it needs a stored goal per user (a schema change).
- PostgreSQL and the browser use different time zone databases. A name the browser knows and PostgreSQL does not is counted in UTC, never an error.
