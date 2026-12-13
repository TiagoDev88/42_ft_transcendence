import * as z from "zod";

// My stats (#62): GET /api/me/stats and the /stats page.
// Metric definitions: docs/product/stats.md.

/** Periods of the stats page: 4 weeks, 3 months (13 weeks), 12 months (52 weeks), all time. */
export const STATS_RANGES = ["4w", "3m", "12m", "all"] as const;
export type StatsRange = (typeof STATS_RANGES)[number];
export const DEFAULT_STATS_RANGE: StatsRange = "3m";

/**
 * Query of `GET /api/me/stats`. Strict: an unknown parameter (a `userId`, for
 * example) is a 400, so nobody can think the route reads another user's
 * stats. The user always comes from the session.
 * `tz` is an IANA time zone (`Europe/Lisbon`); an unknown one falls back to UTC.
 */
export const statsQuerySchema = z
  .strictObject({
    range: z.enum(STATS_RANGES, { error: "Must be one of 4w, 3m, 12m, all" }).optional(),
    tz: z.string().max(64, { error: "At most 64 characters" }).optional(),
  })
  .transform(({ range, tz }) => ({ range: range ?? DEFAULT_STATS_RANGE, tz }));

export type StatsQuery = z.output<typeof statsQuerySchema>;

/** Movies watched in one week or month. `start` is its first day, local date `YYYY-MM-DD`. */
export type StatsBucket = { start: string; count: number };

/** Response of `GET /api/me/stats`. Dates are local dates (`YYYY-MM-DD`) in `timeZone`. */
export type MyStats = {
  range: StatsRange;
  /** The time zone the dates were counted in (UTC when the one asked for is unknown). */
  timeZone: string;
  /** First day counted; null for "all". */
  from: string | null;
  /** Today. */
  to: string;
  /** Movies in Watched whose last watch is in the period. */
  moviesWatched: number;
  /** Sum of their runtimes. */
  minutesWatched: number;
  /** Of those, how many have no runtime (not in minutesWatched). */
  moviesWithoutRuntime: number;
  /** Weeks for 4w, 3m and 12m; months for "all". Empty periods are included, with 0. */
  perPeriod: { unit: "week" | "month"; buckets: StatsBucket[] };
  /** Up to 8 genres, most watched first. A movie counts once for each of its genres. */
  genres: { name: string; count: number }[];
  /** My ratings given or changed in the period, always 5 entries (1 to 5 stars). */
  ratings: { value: 1 | 2 | 3 | 4 | 5; count: number }[];
  /** One decimal; null with no rating in the period. */
  averageRating: number | null;
  /** Consecutive days with a movie watched, all time. `current` ends today or yesterday. */
  streak: { current: number; longest: number };
};
