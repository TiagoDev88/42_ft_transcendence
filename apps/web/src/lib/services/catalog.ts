import "server-only";
import type { ExploreQuery, MovieSummary, Paginated, RatingValue } from "@juno/shared";
import { prisma } from "@/lib/prisma";
import { cachedDiscoverMovies, cachedGetGenres, cachedSearchMovies } from "@/lib/tmdb-api/cached";
import type { CatalogMovie } from "@/lib/tmdb-api/normalize";
import { withMyData, type MyMovieData } from "./my-movie-data";

// The catalog service (#218, Advanced search #13): Search by name and
// Explore, live from TMDB through the cached client, plus my list and my
// rating on each movie. Receives a `userId`, like the other services, so the
// Public API could reuse it.
// The TMDB page comes from the shared cache first; my data is read after it,
// from our database, in ONE query per page (never one per movie), so nothing
// personal enters the cache. A movie that is not stored has no list and no
// rating. TMDB errors (`TmdbError`) go up to the route.

/**
 * Searches movies by title, with my data on each result.
 * @param userId - The user who searches.
 * @param q - The text, already validated (1 to 100 characters).
 * @param page - The page, from 1 to 500.
 * @returns One page of movie cards, ordered by TMDB's relevance.
 * @throws {@link TmdbError} when TMDB fails.
 */
export async function searchCatalog(
  userId: string,
  q: string,
  page: number,
): Promise<Paginated<MovieSummary>> {
  const results = await cachedSearchMovies(q, page);
  return addMyData(userId, results);
}

/**
 * Browses movies with the Explore filters and sort order, with my data on each result.
 * @param userId - The user who explores.
 * @param query - The checked Explore parameters; a filter left out is not applied.
 * @returns One page of movie cards.
 * @throws {@link TmdbError} when TMDB fails.
 */
export async function exploreCatalog(
  userId: string,
  query: ExploreQuery,
): Promise<Paginated<MovieSummary>> {
  const filters = {
    genre: query.genre ?? null,
    year: query.year ?? null,
    minRating: query.minRating ?? null,
    sort: query.sort,
  };
  const results = await cachedDiscoverMovies(filters, query.page);
  return addMyData(userId, results);
}

/**
 * Tells whether a genre id is one of TMDB's movie genres. TMDB ignores an
 * unknown genre silently, so the route answers 400 instead of an unfiltered page.
 * @param genreId - The `genre` of an Explore request.
 * @returns True when the cached genre list has it.
 * @throws {@link TmdbError} when the genre list is not cached and TMDB fails.
 */
export async function isKnownGenre(genreId: number): Promise<boolean> {
  const genres = await cachedGetGenres();
  return genres.some((genre) => genre.id === genreId);
}

/** Adds my data to a TMDB page: one query for the whole page, never one per movie. */
async function addMyData(userId: string, page: Paginated<CatalogMovie>): Promise<Paginated<MovieSummary>> {
  return withMyData(page, await readMyData(userId, page.results.map((movie) => movie.tmdbId)));
}

/**
 * My list and my rating of these movies, in one query: the stored copies of
 * the page's movies, each with my tracking and my rating only.
 * `myRating` is cast to `RatingValue`: only the rating service writes it (1 to 5).
 */
async function readMyData(userId: string, tmdbIds: number[]): Promise<Map<number, MyMovieData>> {
  if (tmdbIds.length === 0) {
    return new Map();
  }
  const stored = await prisma.title.findMany({
    where: { tmdbId: { in: tmdbIds } },
    select: {
      tmdbId: true,
      trackings: { where: { userId }, select: { status: true } },
      ratings: { where: { userId }, select: { value: true } },
    },
  });
  return new Map(
    stored.map((title) => [
      title.tmdbId,
      {
        myStatus: title.trackings[0]?.status ?? null,
        myRating: (title.ratings[0]?.value ?? null) as RatingValue | null,
      },
    ]),
  );
}
