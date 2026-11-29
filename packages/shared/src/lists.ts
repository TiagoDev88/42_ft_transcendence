// My lists and my ratings. Data comes from our database only, never from TMDB.
// Contract: docs/api/web_routes.md (#160).

/** The `status` of a `Tracking` row. */
export type ListStatus = "to_be_watched" | "watching" | "watched" | "dropped";

/** Whole stars, from 1 to 5. */
export type RatingValue = 1 | 2 | 3 | 4 | 5;

export type ListSort = "updated" | "name" | "release";

export type ListItem = {
  tmdbId: number;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  genreIds: number[];
  runtimeMinutes: number | null;
  status: ListStatus;
  /** Last time the movie was marked as watched (ISO 8601); null if never. */
  watchedAt: string | null;
  updatedAt: string;
  myRating: RatingValue | null;
};

/** `GET /api/me/lists`: every list, grouped by status. */
export type ListsByStatus = Record<ListStatus, ListItem[]>;

/** Body of `POST /api/me/lists/{status}/movies`. */
export type AddToListRequest = {
  tmdbId: number;
};

/** Body of `PUT /api/me/movies/{tmdbId}/rating`. */
export type RateMovieRequest = {
  value: RatingValue;
};

/** Response of `PUT /api/me/movies/{tmdbId}/rating`. */
export type MyRating = {
  tmdbId: number;
  value: RatingValue;
};
