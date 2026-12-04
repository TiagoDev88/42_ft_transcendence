// My lists and my ratings. Data comes from our database only, never from TMDB.
// Contract: docs/api/web_routes.md (#160).
import * as z from "zod";

/** The `status` of a `Tracking` row. Validates the `{status}` in list URLs. */
export const listStatusSchema = z.enum(
  ["to_be_watched", "watching", "watched", "dropped"],
  { error: "Unknown list" },
);

export type ListStatus = z.infer<typeof listStatusSchema>;

/** The `?page=` of list routes: a whole number from 1. Text in, number out. */
export const listPageSchema = z
  .string()
  .regex(/^[1-9]\d*$/, { error: "Must be a whole number from 1" })
  .transform(Number)
  .pipe(z.int().max(1000, { error: "Must be a whole number from 1" }));

/** Whole stars, from 1 to 5. */
export type RatingValue = 1 | 2 | 3 | 4 | 5;

export type ListSort = "updated" | "name" | "release";

export type ListItem = {
  tmdbId: number;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  genreIds: number[];
  runtimeMinutes: number | null;
  status: ListStatus;
  /** Last time the movie was marked as watched (ISO 8601); null if never. */
  watchedAt: string | null;
  updatedAt: string;
  myRating: RatingValue | null;
};

/**
 * `GET /api/me/lists`: the latest movies of each list (for the home page rows)
 * and how many movies each list has (for the sidebar and the tabs).
 */
export type ListsOverview = {
  /** Up to 12 per list, last change first. */
  lists: Record<ListStatus, ListItem[]>;
  counts: Record<ListStatus, number>;
};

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
