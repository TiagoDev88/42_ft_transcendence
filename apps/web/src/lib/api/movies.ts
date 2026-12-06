import type { MovieDetails } from "@juno/shared";
import { cache } from "react";

import { mockCatalog } from "@/mocks/catalog";
import { mockLibrary } from "@/mocks/library";
import { MOCK_DELAY_MS, mockMovieDetails } from "@/mocks/movies";

// The movie catalog, as in docs/api/web_routes.md (#161).
//
// TODO(#158): read the movie through the backend (GET /api/catalog/movies/{tmdbId}),
// which asks TMDB and adds my list, my rating and the JUNO average.

// The movie page (#90). null when TMDB has no movie with this id (404).
// cache: the page and its <title> ask once per request.
export const getMovie = cache(async (tmdbId: number): Promise<MovieDetails | null> => {
  await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
  return mockMovieDetails.get(tmdbId) ?? fromLibrary(tmdbId) ?? fromCatalog(tmdbId);
});

// "27205" → 27205. Anything else ("abc", "0", "1.5") is not a TMDB id.
export function parseTmdbId(value: string): number | null {
  return /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
}

// The other mock movies of my lists have no details: build a page with what
// the list knows, so every card opens a movie page.
function fromLibrary(tmdbId: number): MovieDetails | null {
  const item = mockLibrary.find((m) => m.tmdbId === tmdbId);
  if (!item) return null;
  return {
    tmdbId: item.tmdbId,
    title: item.title,
    originalTitle: item.title,
    posterPath: item.posterPath,
    backdropPath: item.backdropPath,
    releaseDate: item.releaseDate,
    voteAverage: null,
    overview: null,
    runtimeMinutes: item.runtimeMinutes,
    genres: [],
    directors: [],
    cast: [],
    junoRating: null,
    myStatus: item.status,
    myRating: item.myRating,
  };
}

// The Discover movies that are in none of my lists (#95).
function fromCatalog(tmdbId: number): MovieDetails | null {
  const movie = mockCatalog.find((m) => m.tmdbId === tmdbId);
  if (!movie) return null;
  return {
    tmdbId: movie.tmdbId,
    title: movie.title,
    originalTitle: movie.title,
    posterPath: movie.posterPath,
    backdropPath: null,
    releaseDate: movie.releaseDate,
    voteAverage: movie.voteAverage,
    overview: null,
    runtimeMinutes: null,
    genres: [],
    directors: [],
    cast: [],
    junoRating: null,
    myStatus: null,
    myRating: null,
  };
}
