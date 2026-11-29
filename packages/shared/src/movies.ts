// Movies from the catalog (TMDB, through our backend).
// Contract: docs/api/web_routes.md (#160).
import type { ListStatus, RatingValue } from "./lists.js";

/** `id` is TMDB's genre id (e.g. 35 = Comedy). */
export type Genre = {
  id: number;
  name: string;
};

/** Sort orders of the Explore page. */
export type CatalogSort = "recent" | "popular" | "top";

/** A movie card in Search and Explore results. */
export type MovieSummary = {
  tmdbId: number;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  genreIds: number[];
  /** TMDB's rating (0 to 10), live from TMDB; not stored in our database. */
  voteAverage: number | null;
};

export type CastMember = {
  name: string;
  character: string | null;
  profilePath: string | null;
};

/** Computed from the ratings of JUNO users. */
export type JunoRating = {
  average: number;
  count: number;
};

/** `GET /api/catalog/movies/{tmdbId}`. Genres come with their names, so no `genreIds`. */
export type MovieDetails = Omit<MovieSummary, "genreIds"> & {
  overview: string | null;
  runtimeMinutes: number | null;
  genres: Genre[];
  cast: CastMember[];
  /** null when no JUNO user has rated the movie yet. */
  junoRating: JunoRating | null;
  /** null when the movie is not in any of my lists. */
  myStatus: ListStatus | null;
  /** null when I have not rated the movie. */
  myRating: RatingValue | null;
};
