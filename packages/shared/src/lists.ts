// My lists and my ratings. Data comes from our database only, never from TMDB.
// Contract: docs/api/web_routes.md (#160).
import * as z from "zod";
import { genreIdSchema, searchTextSchema } from "./catalog.js";

/** The `status` of a `Tracking` row. Validates the `{status}` in list URLs. */
export const listStatusSchema = z.enum(
  ["to_be_watched", "watching", "watched", "dropped"],
  { error: "Unknown list" },
);

export type ListStatus = z.infer<typeof listStatusSchema>;

/** The `?page=` of list routes: a whole number from 1. Text in, number out. */
export const listPageSchema = z
  .string()
  // At most 4 digits before Number(): a huge page gets our message, not
  // Zod's "Too big: expected int..." (#47).
  .regex(/^[1-9]\d{0,3}$/, { error: "Must be a whole number from 1" })
  .transform(Number)
  .pipe(z.int().max(1000, { error: "Must be a whole number from 1" }));

/** Whole stars, from 1 to 5. Validates the `value` of a rating. */
export const ratingValueSchema = z.literal([1, 2, 3, 4, 5], {
  error: "Must be a whole number from 1 to 5",
});

export type RatingValue = z.infer<typeof ratingValueSchema>;

/** The `?sort=` of list routes. */
export const listSortSchema = z.enum(["updated", "name", "release"], {
  error: "Must be one of: updated, name, release",
});

export type ListSort = z.infer<typeof listSortSchema>;

/**
 * `GET /api/me/lists/{status}?q=&genre=&sort=&page=` (#219): every parameter
 * is optional and they combine. `q` and `genre` follow the catalog's rules.
 * A genre that does not exist is not an error: no movie of the list has it.
 */
export const listQuerySchema = z.object({
  q: searchTextSchema.optional(),
  genre: genreIdSchema.optional(),
  sort: listSortSchema.default("updated"),
  page: listPageSchema.default(1),
});

/** The checked parameters of one of my lists. */
export type ListQuery = z.infer<typeof listQuerySchema>;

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
