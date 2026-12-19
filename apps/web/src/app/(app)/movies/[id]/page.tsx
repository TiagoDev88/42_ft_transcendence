import type { CastMember, MovieDetails } from "@juno/shared";
import { Star } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";

import { Card } from "@/components/ui/card";
import { MovieActions } from "@/components/features/movie-actions";
import { MoviePoster } from "@/components/features/movie-poster";
import { getMovie, parseTmdbId } from "@/lib/api/movies";
import { requirePageUser } from "@/lib/api/require-user";
import { backdropUrl, formatRuntime, profileUrl, releaseYear } from "@/lib/tmdb";
import { cn } from "@/lib/utils";

async function load(params: Promise<{ id: string }>): Promise<MovieDetails> {
  // Every private page checks the session itself (docs/auth/protecting_routes.md).
  await requirePageUser();
  const tmdbId = parseTmdbId((await params).id);
  const movie = tmdbId ? await getMovie(tmdbId) : null;
  if (!movie) notFound();
  return movie;
}

export async function generateMetadata({ params }: PageProps<"/movies/[id]">): Promise<Metadata> {
  const tmdbId = parseTmdbId((await params).id);
  const movie = tmdbId ? await getMovie(tmdbId) : null;
  return { title: movie ? `${movie.title} · JUNO` : "Movie not found · JUNO" };
}

// Movie page (#90): backdrop, poster, title, details, synopsis and cast from
// TMDB, my list and my rating, and the JUNO and TMDB ratings. Mobile first:
// one column with my list and rating right under the title; from md up, they
// move to a panel on the right.
export default async function MoviePage({ params }: PageProps<"/movies/[id]">) {
  const movie = await load(params);
  const backdrop = backdropUrl(movie.backdropPath);
  const facts = [releaseYear(movie.releaseDate), formatRuntime(movie.runtimeMinutes)].filter(Boolean);

  return (
    <article className="flex flex-col gap-8 md:gap-10">
      {/* Backdrop: edge to edge on phones, a rounded banner from md up. */}
      <div
        className={cn(
          "relative -mx-4 -mt-5 overflow-hidden bg-linear-to-br from-surface-raised to-bg md:mx-0 md:mt-0 md:rounded-lg",
          backdrop ? "aspect-video md:aspect-auto md:h-80" : "h-28 md:h-40",
        )}
      >
        {backdrop && (
          // unoptimized: the browser loads the image from TMDB, not through our server.
          <Image src={backdrop} alt="" fill priority sizes="100vw" unoptimized className="object-cover" />
        )}
        <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-bg via-bg/40 to-transparent" />
      </div>

      <header className="relative -mt-24 flex items-end gap-4 md:-mt-40 md:gap-8 md:px-8">
        <MoviePoster
          title={movie.title}
          posterPath={movie.posterPath}
          size="w342"
          sizes="(min-width: 768px) 192px, 112px"
          eager
          className="w-28 shrink-0 shadow-poster md:w-48"
        />
        <div className="flex min-w-0 flex-col gap-2 pb-1">
          <h1 className="text-3xl break-words md:text-5xl">{movie.title}</h1>
          {movie.originalTitle !== movie.title && (
            <p lang="" className="text-sm text-text-muted italic">
              {movie.originalTitle}
            </p>
          )}
          {facts.length > 0 && <p className="text-sm text-text-muted">{facts.join(" · ")}</p>}
        </div>
      </header>

      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_18rem] md:gap-10 md:px-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* First on phones, so my list and my rating are right under the title. */}
        <aside aria-label="My list and rating" className="flex flex-col gap-6 md:order-last">
          <Card padding="lg">
            <MovieActions movie={movie} />
          </Card>
          <Ratings movie={movie} />
        </aside>

        <div className="flex min-w-0 flex-col gap-8">
          {movie.genres.length > 0 && (
            <ul aria-label="Genres" className="flex flex-wrap gap-2">
              {movie.genres.map((g) => (
                <li key={g.id} className="rounded-full border border-border px-3 py-1 text-xs text-text-muted">
                  {g.name}
                </li>
              ))}
            </ul>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="text-2xl">Synopsis</h2>
            <p className="max-w-prose text-md leading-relaxed text-text-muted">
              {movie.overview ?? "TMDB has no synopsis for this movie yet."}
            </p>
            {movie.directors.length > 0 && (
              <p className="text-sm text-text-muted">
                Directed by <span className="text-text">{movie.directors.join(", ")}</span>
              </p>
            )}
          </section>

          {movie.cast.length > 0 && <Cast cast={movie.cast} />}
        </div>
      </div>
    </article>
  );
}

// Three ratings, never mixed (#161): the JUNO users' average (stars), and
// TMDB's score (text, 0 to 10). Mine is in MovieActions.
function Ratings({ movie }: { movie: MovieDetails }) {
  const juno = movie.junoRating;
  return (
    <dl className="grid grid-cols-2 gap-3">
      <div className="flex flex-col gap-1 rounded-lg border border-border p-4">
        <dt className="label-overline">JUNO</dt>
        <dd className="flex flex-col gap-0.5">
          {juno ? (
            <>
              <span className="flex items-center gap-1.5 text-xl font-semibold text-text">
                <Star aria-hidden="true" size={18} strokeWidth={1.5} className="fill-accent text-accent" />
                {juno.average.toFixed(1)}
                <span className="sr-only"> out of 5</span>
              </span>
              <span className="text-xs text-text-subtle">
                {juno.count} {juno.count === 1 ? "rating" : "ratings"}
              </span>
            </>
          ) : (
            <span className="text-sm text-text-muted">No ratings yet</span>
          )}
        </dd>
      </div>
      <div className="flex flex-col gap-1 rounded-lg border border-border p-4">
        <dt className="label-overline">TMDB</dt>
        <dd className="flex flex-col gap-0.5">
          {movie.voteAverage !== null ? (
            <>
              <span className="text-xl font-semibold text-text">
                {movie.voteAverage.toFixed(1)}
                <span className="sr-only"> out of 10</span>
              </span>
              <span className="text-xs text-text-subtle">out of 10</span>
            </>
          ) : (
            <span className="text-sm text-text-muted">No score</span>
          )}
        </dd>
      </div>
    </dl>
  );
}

// First actors (up to 10). A row that scrolls sideways on phones, a grid from md up.
function Cast({ cast }: { cast: CastMember[] }) {
  return (
    <section aria-labelledby="cast-title" className="flex flex-col gap-4">
      <h2 id="cast-title" className="text-2xl">
        Cast
      </h2>
      <ul
        // Focusable so the row can be scrolled with the keyboard on phones.
        tabIndex={0}
        aria-labelledby="cast-title"
        className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] md:gap-4 md:overflow-visible md:px-0"
      >
        {cast.map((person) => {
          const photo = profileUrl(person.profilePath);
          return (
            <li
              key={`${person.name}-${person.character}`}
              className="flex w-24 shrink-0 snap-start flex-col gap-2 md:w-auto"
            >
              <span className="relative block aspect-(--poster-ratio) overflow-hidden rounded-md border border-poster-border bg-linear-to-br from-surface-raised to-bg">
                {photo ? (
                  <Image
                    src={photo}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 128px, 96px"
                    unoptimized
                    className="object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center font-display text-2xl text-text-subtle"
                  >
                    {initials(person.name)}
                  </span>
                )}
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm leading-snug font-medium text-text">{person.name}</span>
                {person.character && <span className="text-xs leading-snug text-text-subtle">{person.character}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toUpperCase();
}
