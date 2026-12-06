"use client";

import type { MovieDetails } from "@juno/shared";

import { ListSelector } from "./list-selector";
import { MovieRating } from "./movie-rating";
import { useTracking } from "./use-tracking";

// My list and my rating on the movie page (#90): the same controls and rules
// as the MovieCard (#91, #93).
export function MovieActions({ movie }: { movie: MovieDetails }) {
  const tracking = useTracking({
    tmdbId: movie.tmdbId,
    title: movie.title,
    status: movie.myStatus,
    myRating: movie.myRating,
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 className="label-overline">My list</h2>
        <ListSelector title={movie.title} tracking={tracking} size="md" />
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="label-overline">My rating</h2>
        <MovieRating tracking={tracking} />
      </div>
    </div>
  );
}
