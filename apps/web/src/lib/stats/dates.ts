import type { StatsBucket, StatsRange } from "@juno/shared";

// Calendar arithmetic of the stats (#62), on local dates "YYYY-MM-DD". Pure
// functions: the database returns local dates already (AT TIME ZONE), these
// only compute the period, fill the empty weeks and count streaks.
// Dates are handled as UTC midnights, so no daylight saving change can move
// a day.

const DAY_MS = 86_400_000;

/** Weeks shown for each range ("all" uses months instead). */
export const RANGE_WEEKS: Record<Exclude<StatsRange, "all">, number> = { "4w": 4, "3m": 13, "12m": 52 };

function toTime(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function fromTime(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromTime(toTime(date) + days * DAY_MS);
}

/** Today in `timeZone`, as "YYYY-MM-DD". */
export function localToday(now: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Monday of the week of `date` (ISO weeks, like PostgreSQL's date_trunc('week')). */
export function weekStart(date: string): string {
  const day = new Date(toTime(date)).getUTCDay(); // 0 = Sunday
  return addDays(date, -((day + 6) % 7));
}

/** First day of the month of `date`. */
export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** First day counted for a range: the Monday N-1 weeks before this week's. Null for "all". */
export function rangeStart(range: StatsRange, today: string): string | null {
  if (range === "all") return null;
  return addDays(weekStart(today), -7 * (RANGE_WEEKS[range] - 1));
}

/** Every week from `from` to the week of `today`, with the counts found (0 if none). */
export function fillWeeks(rows: StatsBucket[], from: string, today: string): StatsBucket[] {
  const counts = new Map(rows.map((row) => [row.start, row.count]));
  const last = weekStart(today);
  const buckets: StatsBucket[] = [];
  for (let start = weekStart(from); start <= last; start = addDays(start, 7)) {
    buckets.push({ start, count: counts.get(start) ?? 0 });
  }
  return buckets;
}

/** Every month from the first one with data to the month of `today`. Empty when no data. */
export function fillMonths(rows: StatsBucket[], today: string): StatsBucket[] {
  if (rows.length === 0) return [];
  const counts = new Map(rows.map((row) => [row.start, row.count]));
  const first = rows.map((row) => row.start).sort()[0];
  const last = monthStart(today);
  const buckets: StatsBucket[] = [];
  let [year, month] = first.split("-").map(Number);
  for (;;) {
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    if (start > last) break;
    buckets.push({ start, count: counts.get(start) ?? 0 });
    month += 1;
    if (month === 13) {
      month = 1;
      year += 1;
    }
  }
  return buckets;
}

/**
 * Streaks from the days with at least one movie watched (sorted, distinct).
 * `longest`: the longest run of consecutive days. `current`: the run that
 * ends today, or yesterday (today is not over yet); 0 otherwise.
 */
export function streaks(days: string[], today: string): { current: number; longest: number } {
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of days) {
    run = previous !== null && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  const alive = previous === today || previous === addDays(today, -1);
  return { current: alive ? run : 0, longest };
}
