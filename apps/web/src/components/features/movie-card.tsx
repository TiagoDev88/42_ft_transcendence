"use client";

import type { ListStatus, RatingValue } from "@juno/shared";
import { Star } from "lucide-react";
import Link from "next/link";

import { cardVariants } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { releaseYear } from "@/lib/tmdb";
import { cn } from "@/lib/utils";

import { ListSelector } from "./list-selector";
import { MoviePoster } from "./movie-poster";
import { useTracking } from "./use-tracking";

// What a card needs. Both ListItem (my lists) and MovieSummary (search,
// Discover) have these fields (#161).
export type CardMovie = {
  tmdbId: number;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  status: ListStatus | null;
  myRating: RatingValue | null;
};

type MovieCardProps = {
  movie: CardMovie;
  // "poster": grids and rows of posters. "row": compact list on phones.
  // "auto": a row on phones and a poster from md up (my lists).
  layout?: "poster" | "row" | "auto";
  // Load the poster now: see MoviePoster.
  eager?: boolean;
  className?: string;
};

function Meta({ year, rating }: { year: string | null; rating: RatingValue | null }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-text-subtle">
      {year}
      {year && rating && <span aria-hidden="true">·</span>}
      {rating && (
        <span className="flex items-center gap-0.5 text-text-muted">
          <Star aria-hidden="true" size={12} strokeWidth={1.5} className="fill-accent text-accent" />
          {rating}
          <span className="sr-only"> out of 5, my rating</span>
        </span>
      )}
    </span>
  );
}

// A movie with its list and my rating (#91). The list can be changed from
// the card; the rating is shown here and changed on the movie page (#93).
export function MovieCard({ movie, layout = "poster", eager = false, className }: MovieCardProps) {
  const tracking = useTracking(movie);
  const href = `/movies/${movie.tmdbId}`;
  const year = releaseYear(movie.releaseDate);

  if (layout === "auto") {
    return (
      <article
        className={cn(
          cardVariants({ padding: "none" }),
          "flex items-center gap-3 p-2.5",
          "md:flex-col md:items-stretch md:gap-2.5 md:rounded-none md:border-0 md:bg-transparent md:p-0",
          className,
        )}
      >
        <Link href={href} tabIndex={-1} aria-hidden="true" className="relative block w-14 shrink-0 md:w-auto">
          <MoviePoster
            title={movie.title}
            posterPath={movie.posterPath}
            sizes="(min-width: 768px) 220px, 56px"
            showTitle="md"
            eager={eager}
          />
          {tracking.status && (
            <StatusBadge
              status={tracking.status}
              className="absolute top-2.5 left-2.5 hidden shadow-overlay md:inline-flex"
            />
          )}
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-2 md:gap-2.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="truncate font-sans text-base font-medium">
              <Link href={href} className="text-text hover:text-text">
                {movie.title}
              </Link>
            </h3>
            <Meta year={year} rating={tracking.rating} />
          </div>
          <ListSelector title={movie.title} tracking={tracking} />
        </div>
      </article>
    );
  }

  if (layout === "row") {
    return (
      <article
        className={cn(cardVariants({ padding: "none" }), "flex items-center gap-3 p-2.5", className)}
      >
        <Link href={href} tabIndex={-1} aria-hidden="true" className="w-14 shrink-0">
          <MoviePoster
            title={movie.title}
            posterPath={movie.posterPath}
            size="w185"
            sizes="56px"
            showTitle={false}
            eager={eager}
          />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="truncate font-sans text-base font-medium">
              <Link href={href} className="text-text hover:text-text">
                {movie.title}
              </Link>
            </h3>
            <Meta year={year} rating={tracking.rating} />
          </div>
          <ListSelector title={movie.title} tracking={tracking} />
        </div>
      </article>
    );
  }

  return (
    <article className={cn("flex flex-col gap-2.5", className)}>
      <Link href={href} tabIndex={-1} aria-hidden="true" className="relative block">
        <MoviePoster title={movie.title} posterPath={movie.posterPath} eager={eager} />
        {tracking.status && (
          <StatusBadge status={tracking.status} className="absolute top-2.5 left-2.5 shadow-overlay" />
        )}
      </Link>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="truncate font-sans text-base font-medium">
          <Link href={href} className="text-text hover:text-text">
            {movie.title}
          </Link>
        </h3>
        <Meta year={year} rating={tracking.rating} />
      </div>
      <ListSelector title={movie.title} tracking={tracking} />
    </article>
  );
}
