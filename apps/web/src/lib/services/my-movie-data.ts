import type { ListStatus, MovieSummary, Paginated, RatingValue } from "@juno/shared";
import type { CatalogMovie } from "@/lib/tmdb-api/normalize";

// Adds my list and my rating to each movie of a catalog page (#218): the
// `myStatus` and `myRating` of `MovieSummary` (docs/api/web_routes.md,
// "Catalog"). The catalog service reads them from our database in one query
// per page; this file only merges them into the TMDB page.
// Pure: no database, no `server-only`, so the unit tests import it.

/** My list and my rating of one movie. */
export type MyMovieData = {
  myStatus: ListStatus | null;
  myRating: RatingValue | null;
};

/** For a movie that is in none of my lists and that I have not rated. */
const NOTHING_MINE: MyMovieData = { myStatus: null, myRating: null };

/**
 * Adds my data to every movie of a page; the page's numbers stay as they are.
 * @param page - A page from the TMDB client, without my data.
 * @param mine - My data by TMDB id; a movie missing from it gets `null` and `null`.
 * @returns The page with `myStatus` and `myRating` on each movie.
 */
export function withMyData(
  page: Paginated<CatalogMovie>,
  mine: Map<number, MyMovieData>,
): Paginated<MovieSummary> {
  return {
    ...page,
    results: page.results.map((movie) => ({ ...movie, ...(mine.get(movie.tmdbId) ?? NOTHING_MINE) })),
  };
}
