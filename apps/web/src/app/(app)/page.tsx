import type { ListItem } from "@juno/shared";
import { Bookmark, CircleCheck, Clock, Film, Star, Users } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { ActivityFeed } from "@/components/features/activity-feed";
import { Greeting } from "@/components/features/greeting";
import { MarkWatchedButton } from "@/components/features/mark-watched-button";
import { MovieCard } from "@/components/features/movie-card";
import { MoviePoster } from "@/components/features/movie-poster";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/section-header";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusBadge } from "@/components/ui/status-badge";
import { getActivity } from "@/lib/api/activity";
import { getGenres } from "@/lib/api/catalog";
import { getFriendIds } from "@/lib/api/friends";
import { getOverview } from "@/lib/api/lists";
import { requirePageUser } from "@/lib/api/require-user";
import { listHref } from "@/lib/lists";
import { backdropUrl, formatRuntime, releaseYear } from "@/lib/tmdb";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview · JUNO" };

const panel = "flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 md:p-5";

// The last movie added to Watching, with "Mark as watched" (design M-Overview).
async function Hero({ movie }: { movie: ListItem }) {
  const genres = await getGenres();
  const names = movie.genreIds.map((id) => genres.find((g) => g.id === id)?.name).filter(Boolean);
  const facts = [releaseYear(movie.releaseDate), formatRuntime(movie.runtimeMinutes), names.slice(0, 2).join(", ")];
  const backdrop = backdropUrl(movie.backdropPath, "w780");

  return (
    <section
      aria-labelledby="hero-title"
      className="relative flex min-h-72 flex-col justify-end gap-3 overflow-hidden rounded-lg border border-border bg-[radial-gradient(120%_120%_at_78%_30%,var(--color-accent-muted),var(--color-surface)_70%)] p-4 md:p-6"
    >
      {backdrop && (
        <>
          {/* unoptimized: the browser loads the image from TMDB, not through our server. */}
          <Image
            src={backdrop}
            alt=""
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            unoptimized
            className="object-cover"
          />
          <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-bg via-bg/70 to-bg/10" />
        </>
      )}
      <span className="eyebrow relative mb-auto">Last added to Watching</span>
      <div className="relative flex flex-col gap-2 pt-10">
        <StatusBadge status="watching" className="self-start" />
        <h2 id="hero-title" className="text-3xl break-words md:text-4xl">
          {movie.title}
        </h2>
        <p className="text-sm text-text-muted">{facts.filter(Boolean).join(" · ")}</p>
      </div>
      <div className="relative grid grid-cols-2 gap-2 md:flex">
        <MarkWatchedButton movie={movie} />
        <Link href={`/movies/${movie.tmdbId}`} className={buttonVariants({ variant: "outline" })}>
          Open movie
        </Link>
      </div>
    </section>
  );
}

// A row of posters: it scrolls sideways on phones, a grid from md up.
// "relative" keeps the cards' sr-only text inside the scrolling row.
function MovieRow({ movies, label }: { movies: ListItem[]; label: string }) {
  return (
    <ul
      aria-label={label}
      className="relative -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(var(--poster-min),1fr))] md:gap-x-4 md:gap-y-7 md:overflow-visible md:px-0"
    >
      {movies.slice(0, 6).map((movie) => (
        <li key={movie.tmdbId} className="w-31 shrink-0 md:w-auto">
          <MovieCard movie={movie} />
        </li>
      ))}
    </ul>
  );
}

// Overview (#80, screens.md and design M-Overview): greeting, the last movie
// in Watching, my stats, my Watching and To be watched rows, friends'
// activity and my recent ratings. A new user sees one EmptyState instead.
export default async function Home() {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  const me = await requirePageUser();
  const [{ lists, counts, minutesWatched, averageRating, ratingsCount, recentRatings }, friendIds, { activities }] =
    await Promise.all([getOverview(), getFriendIds(me.id), getActivity(me.id, { since: undefined, limit: 5 })]);
  const empty = Object.values(counts).every((n) => n === 0);
  const hero = lists.watching[0];

  return (
    <div className="flex flex-col gap-8 md:gap-10">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-3xl md:text-4xl">
          <Greeting name={me.name} />
        </h1>
        {!empty && (
          <p className="text-text-muted">
            {counts.watching} {counts.watching === 1 ? "movie" : "movies"} in Watching and {counts.to_be_watched}{" "}
            waiting for you.
          </p>
        )}
      </header>

      {empty ? (
        <EmptyState
          icon={Film}
          title="Start your library"
          text="Find a movie and add it to one of your lists."
          action={
            <Link href="/discover" className={buttonVariants()}>
              Discover movies
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {hero && <Hero movie={hero} />}
            <section aria-label="My stats" className="grid grid-cols-2 gap-2 md:gap-4">
              <StatTile icon={CircleCheck} value={counts.watched} label="Movies watched" />
              <StatTile icon={Clock} value={`${Math.round(minutesWatched / 60)}h`} label="Time watched" />
              <StatTile
                icon={Star}
                value={averageRating === null ? "–" : averageRating.toFixed(1)}
                label="Average rating"
              />
              <StatTile icon={Bookmark} value={counts.to_be_watched} label="To be watched" />
            </section>
          </div>

          {lists.watching.length > 0 && (
            <section className="flex flex-col gap-4">
              <SectionHeader
                eyebrow="In motion"
                title="Watching"
                action={{ href: listHref("watching"), label: "See list" }}
              />
              <MovieRow movies={lists.watching} label="Watching" />
            </section>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {/* The last 5, live (#100); the rest on /activity. */}
            <section aria-labelledby="activity-title" className={panel}>
              <div className="flex items-center justify-between gap-4">
                <h2 id="activity-title" className="text-xl">
                  Friends&apos; activity
                </h2>
                {friendIds.length > 0 && (
                  <Link
                    href="/activity"
                    className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent hover:underline md:min-h-0"
                  >
                    View all <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>
              {friendIds.length === 0 ? (
                <div className="flex flex-col items-start gap-3">
                  <p className="text-sm text-text-muted">No activity yet. Add friends to see what they watch.</p>
                  <Link href="/friends" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}>
                    <Users aria-hidden="true" size={16} strokeWidth={1.5} />
                    Go to friends
                  </Link>
                </div>
              ) : (
                <ActivityFeed
                  initial={activities}
                  limit={5}
                  empty={<p className="text-sm text-text-muted">Nothing new from your friends yet.</p>}
                />
              )}
            </section>

            <section aria-labelledby="ratings-title" className={panel}>
              <h2 id="ratings-title" className="text-xl">
                Recent ratings
              </h2>
              {averageRating === null ? (
                <p className="text-sm text-text-muted">Rate a movie you watched and it shows up here.</p>
              ) : (
                <>
                  <p className="flex items-baseline gap-2">
                    <span className="font-display text-4xl font-semibold">{averageRating.toFixed(1)}</span>
                    <span className="text-sm text-text-muted">
                      average from {ratingsCount} {ratingsCount === 1 ? "rating" : "ratings"}
                    </span>
                  </p>
                  <ul className="flex flex-col gap-1">
                    {recentRatings.map((m) => (
                      <li key={m.tmdbId}>
                        <Link
                          href={`/movies/${m.tmdbId}`}
                          className="flex min-h-11 items-center gap-3 rounded-md py-1 text-text hover:text-text"
                        >
                          <MoviePoster
                            title={m.title}
                            posterPath={m.posterPath}
                            size="w185"
                            sizes="32px"
                            showTitle={false}
                            className="w-8 shrink-0"
                          />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-sm font-medium">{m.title}</span>
                            <span className="text-xs text-text-subtle">{releaseYear(m.releaseDate)}</span>
                          </span>
                          <span className="flex items-center gap-1 text-sm font-semibold">
                            <Star aria-hidden="true" size={14} strokeWidth={1.5} className="fill-accent text-accent" />
                            {m.myRating}
                            <span className="sr-only"> out of 5</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          {lists.to_be_watched.length > 0 && (
            <section className="flex flex-col gap-4">
              <SectionHeader
                eyebrow="Up next"
                title="To be watched"
                action={{ href: listHref("to_be_watched"), label: `Browse ${counts.to_be_watched} movies` }}
              />
              <MovieRow movies={lists.to_be_watched} label="To be watched" />
            </section>
          )}
        </>
      )}
    </div>
  );
}
