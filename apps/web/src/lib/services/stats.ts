import "server-only";
import type { MyStats, StatsBucket, StatsRange } from "@juno/shared";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { fillMonths, fillWeeks, localToday, rangeStart, streaks } from "@/lib/stats/dates";

// My stats (#62): what I watched and rated, counted in my time zone.
// Definitions: docs/product/stats.md. Used by GET /api/me/stats and /stats.
//
// - The user id is always the caller's (from the session): there is no way
//   to ask for another user's stats (IDOR, issue #62).
// - Every number is computed by PostgreSQL (count, sum, group by). Only
//   aggregates come back: at most one row per week, genre, star or day.
// - Raw SQL because Prisma's groupBy cannot group by an expression (the week
//   of a date in a time zone). Every value is a bound parameter ($1, $2...):
//   the time zone and the dates never become part of the SQL text.
//
// Columns are `timestamp(3)` holding UTC (Prisma's default), so a local time
// is `(col AT TIME ZONE 'UTC') AT TIME ZONE <tz>`: the first step says "this
// is UTC", the second converts to the wall clock of <tz>.

const GENRES_SHOWN = 8;

type Counts = { movies: number; minutes: number; noRuntime: number };

async function queryStats(userId: string, range: StatsRange, timeZone: string, now: Date): Promise<MyStats> {
  const today = localToday(now, timeZone);
  const from = rangeStart(range, today);
  const unit = range === "all" ? "month" : "week";

  const watchedLocal = Prisma.sql`(t."watchedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}`;
  const ratedLocal = Prisma.sql`(r."updatedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}`;
  // A movie counts when it is in Watched now (the Overview counts the same way).
  const watched = Prisma.sql`t."userId" = ${userId}::uuid AND t.status = 'watched' AND t."watchedAt" IS NOT NULL`;
  const watchedInRange = from ? Prisma.sql`${watched} AND ${watchedLocal} >= ${from}::date` : watched;
  const ratedInRange = from
    ? Prisma.sql`r."userId" = ${userId}::uuid AND ${ratedLocal} >= ${from}::date`
    : Prisma.sql`r."userId" = ${userId}::uuid`;

  const [[counts], periods, genres, ratings, days] = await Promise.all([
    prisma.$queryRaw<Counts[]>`
      SELECT count(*)::int AS movies,
             coalesce(sum(ti."runtimeMinutes"), 0)::int AS minutes,
             (count(*) FILTER (WHERE ti."runtimeMinutes" IS NULL))::int AS "noRuntime"
      FROM tracking t JOIN title ti ON ti.id = t."titleId"
      WHERE ${watchedInRange}`,
    prisma.$queryRaw<StatsBucket[]>`
      SELECT to_char(date_trunc(${unit}, ${watchedLocal}), 'YYYY-MM-DD') AS start, count(*)::int AS count
      FROM tracking t
      WHERE ${watchedInRange}
      GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<{ name: string; count: number }[]>`
      SELECT g.name, count(*)::int AS count
      FROM tracking t
      JOIN title_genre tg ON tg."titleId" = t."titleId"
      JOIN genre g ON g.id = tg."genreId"
      WHERE ${watchedInRange}
      GROUP BY g.id, g.name
      ORDER BY count DESC, g.name ASC
      LIMIT ${GENRES_SHOWN}`,
    prisma.$queryRaw<{ value: number; count: number }[]>`
      SELECT r.value, count(*)::int AS count
      FROM title_rating r
      WHERE ${ratedInRange}
      GROUP BY r.value`,
    // Streaks are all time: one row per day with a movie watched.
    prisma.$queryRaw<{ day: string }[]>`
      SELECT DISTINCT to_char(${watchedLocal}, 'YYYY-MM-DD') AS day
      FROM tracking t
      WHERE ${watched}
      ORDER BY 1`,
  ]);

  const byValue = new Map(ratings.map((row) => [row.value, row.count]));
  const distribution = ([1, 2, 3, 4, 5] as const).map((value) => ({ value, count: byValue.get(value) ?? 0 }));
  const rated = distribution.reduce((total, row) => total + row.count, 0);
  const stars = distribution.reduce((total, row) => total + row.value * row.count, 0);

  return {
    range,
    timeZone,
    from,
    to: today,
    moviesWatched: counts.movies,
    minutesWatched: counts.minutes,
    moviesWithoutRuntime: counts.noRuntime,
    perPeriod: {
      unit,
      buckets: unit === "week" && from ? fillWeeks(periods, from, today) : fillMonths(periods, today),
    },
    genres,
    ratings: distribution,
    averageRating: rated === 0 ? null : Math.round((stars / rated) * 10) / 10,
    streak: streaks(
      days.map((row) => row.day),
      today,
    ),
  };
}

// PostgreSQL and the JavaScript runtime ship their own time zone databases.
// A name one knows and the other does not would fail the query: then count
// in UTC (the response says which zone was used) rather than answer 500.
function isUnknownTimeZone(error: unknown): boolean {
  return /time zone .* not recognized/i.test(error instanceof Error ? error.message : String(error));
}

/** My stats for a range, in `timeZone` (already validated by resolveTimeZone). */
export async function getMyStats(
  userId: string,
  range: StatsRange,
  timeZone: string,
  now: Date = new Date(),
): Promise<MyStats> {
  try {
    return await queryStats(userId, range, timeZone, now);
  } catch (error) {
    if (timeZone !== "UTC" && isUnknownTimeZone(error)) {
      return queryStats(userId, range, "UTC", now);
    }
    throw error;
  }
}
