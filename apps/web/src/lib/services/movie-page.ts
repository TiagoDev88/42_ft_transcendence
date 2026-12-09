import "server-only";
import type { MovieDetails, RatingValue } from "@juno/shared";
import { prisma } from "@/lib/prisma";
import { cachedGetMovie } from "@/lib/tmdb-api/cached";
import type { CatalogMovieDetails } from "@/lib/tmdb-api/normalize";
import { toJunoRating } from "./juno-rating";
import { refreshLocalTitleIfStale } from "./local-title";

// The movie page (#205, docs/api/web_routes.md `GET /api/catalog/movies/{tmdbId}`):
// TMDB's data about a movie plus what JUNO knows about it. Receives a `userId`,
// so the website route (session) and the Public API (#47, API key) share it.
// The TMDB part comes from the shared cache; the personal part (`myStatus`,
// `myRating`) and the JUNO average are read from our database after it, so
// they never enter the cache. Our queries find the movie through its `tmdbId`
// (the `Title` relation): a movie that is not stored simply has no list, no
// rating and no average.
// `myRating` is cast to `RatingValue`: only the rating service writes ratings,
// and it accepts 1 to 5 only.

/**
 * Builds the movie page for one user.
 * @param userId - The user looking at the page (session or API key).
 * @param tmdbId - TMDB's movie id, already validated.
 * @returns The movie from TMDB with `myStatus`, `myRating` and `junoRating`.
 * @throws {@link TmdbError} when TMDB fails: `not_found`, `unavailable` or `busy`.
 */
export async function getMovieDetails(userId: string, tmdbId: number): Promise<MovieDetails> {
  const movie = await cachedGetMovie(tmdbId);

  const [tracking, rating, ratings] = await Promise.all([
    prisma.tracking.findFirst({
      where: { userId, title: { tmdbId } },
      select: { status: true },
    }),
    prisma.titleRating.findFirst({
      where: { userId, title: { tmdbId } },
      select: { value: true },
    }),
    prisma.titleRating.aggregate({
      where: { title: { tmdbId } },
      _avg: { value: true },
      _count: { _all: true },
    }),
    refreshWithoutFailing(movie),
  ]);

  return {
    ...movie,
    myStatus: tracking?.status ?? null,
    myRating: (rating?.value ?? null) as RatingValue | null,
    junoRating: toJunoRating(ratings._avg.value, ratings._count._all),
  };
}

/**
 * Refreshes the local copy without ever failing the page: the user already
 * has everything the page shows, so a failed refresh is only logged and tried
 * again the next time the page is opened.
 */
async function refreshWithoutFailing(movie: CatalogMovieDetails): Promise<void> {
  try {
    await refreshLocalTitleIfStale(movie);
  } catch (error) {
    console.error(
      `movie-page: refresh of movie ${movie.tmdbId} failed (${error instanceof Error ? error.name : "unknown"})`,
    );
  }
}
