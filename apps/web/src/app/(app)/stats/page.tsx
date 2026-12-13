import { DEFAULT_STATS_RANGE, STATS_RANGES, type StatsRange } from "@juno/shared";
import { CircleCheck, Clock, Flame, Star } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { BarList, ColumnChart } from "@/components/features/stats-charts";
import { buttonVariants } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkTabs } from "@/components/ui/link-tabs";
import { SectionHeader } from "@/components/ui/section-header";
import { StatTile } from "@/components/ui/stat-tile";
import { requirePageUser } from "@/lib/api/require-user";
import { getMyStats } from "@/lib/services/stats";
import { resolveTimeZone, TIME_ZONE_COOKIE } from "@/lib/timezone";

import { TimeZoneSync } from "./time-zone-sync";

export const metadata: Metadata = { title: "Stats · JUNO" };

const RANGE_LABEL: Record<StatsRange, string> = {
  "4w": "4 weeks",
  "3m": "3 months",
  "12m": "12 months",
  all: "All time",
};

function rangeFrom(value: string | string[] | undefined): StatsRange {
  return STATS_RANGES.find((range) => range === value) ?? DEFAULT_STATS_RANGE;
}

/** 754 → "12h 34m"; 45 → "45m". */
function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours === 0 ? `${rest}m` : `${hours}h ${String(rest).padStart(2, "0")}m`;
}

function days(count: number): string {
  return `${count} ${count === 1 ? "day" : "days"}`;
}

// My stats (#62, screens.md "Stats", definitions in docs/product/stats.md):
// what I watched and rated, in my time zone, for a period chosen in the URL
// (?range=4w|3m|12m|all). Only my own data: the user comes from the session,
// the page takes no user parameter. Reads the database only, so it works
// when TMDB is down.
export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const range = rangeFrom((await searchParams).range);
  const timeZone = resolveTimeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value);
  const stats = await getMyStats(me.id, range, timeZone);

  const { unit, buckets } = stats.perPeriod;
  const rated = stats.ratings.reduce((total, row) => total + row.count, 0);
  const perWeek = unit === "week" && buckets.length > 0 ? stats.moviesWatched / buckets.length : null;
  const nothing = stats.moviesWatched === 0 && rated === 0;

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <TimeZoneSync />
      <SectionHeader
        as="h1"
        eyebrow="My library"
        title="Stats"
        description={`What you watched and rated. Days and weeks in ${stats.timeZone.replaceAll("_", " ")}.`}
      />

      <LinkTabs
        label="Period"
        tabs={STATS_RANGES.map((value) => ({
          href: value === DEFAULT_STATS_RANGE ? "/stats" : `/stats?range=${value}`,
          label: RANGE_LABEL[value],
          active: value === range,
        }))}
      />

      <section aria-label="Summary" className="grid grid-cols-2 gap-2 md:gap-4 lg:grid-cols-4">
        <StatTile
          icon={CircleCheck}
          value={stats.moviesWatched}
          label="Movies watched"
          sublabel={perWeek !== null ? `${perWeek.toFixed(1)} per week` : undefined}
        />
        <StatTile
          icon={Clock}
          value={duration(stats.minutesWatched)}
          label="Time watched"
          sublabel={
            stats.moviesWithoutRuntime > 0
              ? `${stats.moviesWithoutRuntime} ${stats.moviesWithoutRuntime === 1 ? "movie" : "movies"} without runtime not counted`
              : undefined
          }
        />
        <StatTile
          icon={Flame}
          value={days(stats.streak.current)}
          label="Current streak"
          sublabel={`Longest: ${days(stats.streak.longest)}`}
        />
        <StatTile
          icon={Star}
          value={stats.averageRating === null ? "–" : stats.averageRating.toFixed(1)}
          label="Average rating"
          sublabel={rated === 0 ? "No ratings in this period" : `${rated} ${rated === 1 ? "rating" : "ratings"}`}
        />
      </section>

      {nothing ? (
        <EmptyState
          title={range === "all" ? "No stats yet" : `Nothing in the last ${RANGE_LABEL[range]}`}
          text="Mark a movie as watched or rate one, and your stats show up here."
          action={
            <Link href="/discover" className={buttonVariants()}>
              Discover movies
            </Link>
          }
        />
      ) : (
        <>
          <Panel titleId="stats-per-period" title={unit === "week" ? "Movies per week" : "Movies per month"}>
            <ColumnChart
              buckets={buckets}
              unit={unit}
              caption={`Movies watched per ${unit}, ${RANGE_LABEL[range].toLowerCase()}`}
            />
          </Panel>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Panel titleId="stats-genres" title="Top genres">
              {stats.genres.length === 0 ? (
                <p className="text-sm text-text-muted">No genres for the movies of this period.</p>
              ) : (
                <BarList
                  items={stats.genres.map((genre) => ({ key: genre.name, label: genre.name, count: genre.count }))}
                  unit={["movie", "movies"]}
                />
              )}
            </Panel>
            <Panel titleId="stats-ratings" title="My ratings">
              {rated === 0 ? (
                <p className="text-sm text-text-muted">No ratings in this period.</p>
              ) : (
                <BarList
                  items={[...stats.ratings].reverse().map((row) => ({
                    key: String(row.value),
                    label: `${row.value} ${row.value === 1 ? "star" : "stars"}`,
                    count: row.count,
                  }))}
                  unit={["rating", "ratings"]}
                />
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
