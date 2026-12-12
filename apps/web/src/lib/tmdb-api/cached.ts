import "server-only";
import type { Genre, Paginated } from "@juno/shared";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import type { DiscoverFilters } from "./discover-params";
import { isTransient, settleTmdb, unwrapTmdb, type TmdbFailure, type TmdbOutcome } from "./errors";
import { tmdbDiscoverMovies, tmdbGetGenres, tmdbGetMovie, tmdbSearchMovies } from "./movies";
import type { CatalogMovie, CatalogMovieDetails } from "./normalize";

// The four TMDB functions of movies.ts with Next.js's cache (#172,
// using_tmdb.md section 9). The routes import this file; the seed (#140)
// imports movies.ts, because `"use cache"` only works inside Next.js.
// Names: `cached*` here, `tmdb*` in movies.ts, so a route that imports the
// uncached version by mistake shows it in the name.
// The cache lives in the server's memory and is shared by every user: the
// arguments (query, filters, page, id) are the key, so these functions must
// never receive anything personal. `myStatus` and `myRating` are added by the
// routes, outside the cache. Only real calls to TMDB reach the metrics.
// Lifetimes (Next.js profiles): `minutes` is refreshed after 1 minute and
// expires after 1 hour; `hours` after 1 hour / 1 day; `days` after 1 day / 1 week.
// After the refresh time, the old result is still served while a new one is
// fetched in the background (stale-while-revalidate).
// Errors: a TmdbError thrown inside `"use cache"` reaches the caller as a
// plain Error, so the routes' `instanceof TmdbError` failed and every TMDB
// error answered 500. Each `*Outcome` function below returns the error as
// data instead (settleTmdb). A transient TMDB error (502, 503) must not stay
// in the cache: the failure is tagged, and the exported function expires that
// tag at once (`expire: 0`), so the next request asks TMDB again. A missing
// movie (404) is TMDB's real answer: it is kept for minutes, so asking for the
// same unknown id again does not use up our rate limit. Then the error is
// thrown again (unwrapTmdb). revalidateTag only works in Route Handlers and
// Server Functions, so these functions must not be called while rendering a page.

/** The tag of every cached TMDB failure. */
const FAILURE_TAG = "tmdb-failure";

/**
 * {@link tmdbSearchMovies}, cached for minutes: results change constantly.
 * "Dune" and "dune" share one cache entry, because TMDB ignores capitals.
 * @param query - The text, already validated.
 * @param page - The page, from 1 to 500.
 * @returns One page of movie cards.
 * @throws {@link TmdbError} when TMDB fails.
 */
export async function cachedSearchMovies(
  query: string,
  page: number,
): Promise<Paginated<CatalogMovie>> {
  return expireFailureAndUnwrap(await searchMoviesOutcome(lowerAToZ(query), page));
}

/**
 * Lowers only A to Z: `toLowerCase()` changes other alphabets in a way that TMDB
 * does not match (checked on 10 Dec 2026: "İstanbul" went from 222 movies to 0).
 * @param text - The text of a search.
 * @returns The same text with its letters A to Z in lower case.
 */
export function lowerAToZ(text: string): string {
  return text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

async function searchMoviesOutcome(
  query: string,
  page: number,
): Promise<TmdbOutcome<Paginated<CatalogMovie>>> {
  "use cache";
  const outcome = await settleTmdb(tmdbSearchMovies(query, page));
  if (outcome.ok) cacheLife("minutes");
  else cacheFailure(outcome.failure);
  return outcome;
}

/**
 * {@link tmdbDiscoverMovies}, cached for minutes: results change constantly.
 * @param filters - The Explore filters, already validated.
 * @param page - The page, from 1 to 500.
 * @returns One page of movie cards.
 * @throws {@link TmdbError} when TMDB fails.
 */
export async function cachedDiscoverMovies(
  filters: DiscoverFilters,
  page: number,
): Promise<Paginated<CatalogMovie>> {
  return expireFailureAndUnwrap(await discoverMoviesOutcome(filters, page));
}

async function discoverMoviesOutcome(
  filters: DiscoverFilters,
  page: number,
): Promise<TmdbOutcome<Paginated<CatalogMovie>>> {
  "use cache";
  const outcome = await settleTmdb(tmdbDiscoverMovies(filters, page));
  if (outcome.ok) cacheLife("minutes");
  else cacheFailure(outcome.failure);
  return outcome;
}

/**
 * {@link tmdbGetGenres}, cached for days: the list almost never changes.
 * @returns TMDB's movie genres.
 * @throws {@link TmdbError} when TMDB fails.
 */
export async function cachedGetGenres(): Promise<Genre[]> {
  return expireFailureAndUnwrap(await genresOutcome());
}

async function genresOutcome(): Promise<TmdbOutcome<Genre[]>> {
  "use cache";
  const outcome = await settleTmdb(tmdbGetGenres());
  if (outcome.ok) cacheLife("days");
  else cacheFailure(outcome.failure);
  return outcome;
}

/**
 * {@link tmdbGetMovie}, cached for hours: movie details change rarely.
 * @param tmdbId - TMDB's movie id, already validated.
 * @returns The movie page data from TMDB.
 * @throws {@link TmdbError} when TMDB fails (`not_found` for an unknown id).
 */
export async function cachedGetMovie(tmdbId: number): Promise<CatalogMovieDetails> {
  return expireFailureAndUnwrap(await movieOutcome(tmdbId));
}

async function movieOutcome(tmdbId: number): Promise<TmdbOutcome<CatalogMovieDetails>> {
  "use cache";
  const outcome = await settleTmdb(tmdbGetMovie(tmdbId));
  if (outcome.ok) cacheLife("hours");
  else cacheFailure(outcome.failure);
  return outcome;
}

/**
 * Inside `"use cache"`: a missing movie is kept for minutes; a transient
 * failure gets the shortest lifetime and the failure tag.
 */
function cacheFailure(failure: TmdbFailure): void {
  if (!isTransient(failure)) {
    cacheLife("minutes");
    return;
  }
  cacheLife("seconds");
  cacheTag(FAILURE_TAG);
}

/** Outside the cache: a transient failure expires at once; any failure is thrown as a TmdbError. */
function expireFailureAndUnwrap<T>(outcome: TmdbOutcome<T>): T {
  if (!outcome.ok && isTransient(outcome.failure)) revalidateTag(FAILURE_TAG, { expire: 0 });
  return unwrapTmdb(outcome);
}
