import "server-only";
import type { Genre, Paginated } from "@juno/shared";
import { cacheLife } from "next/cache";
import type { DiscoverFilters } from "./discover-params";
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
// To check during implementation: a TMDB error must not stay in the cache.

/**
 * {@link tmdbSearchMovies}, cached for minutes: results change constantly.
 * @param query - The text, already validated.
 * @param page - The page, from 1 to 500.
 * @returns One page of movie cards.
 */
export async function cachedSearchMovies(
  query: string,
  page: number,
): Promise<Paginated<CatalogMovie>> {
  "use cache";
  cacheLife("minutes");
  return tmdbSearchMovies(query, page);
}

/**
 * {@link tmdbDiscoverMovies}, cached for minutes: results change constantly.
 * @param filters - The Explore filters, already validated.
 * @param page - The page, from 1 to 500.
 * @returns One page of movie cards.
 */
export async function cachedDiscoverMovies(
  filters: DiscoverFilters,
  page: number,
): Promise<Paginated<CatalogMovie>> {
  "use cache";
  cacheLife("minutes");
  return tmdbDiscoverMovies(filters, page);
}

/**
 * {@link tmdbGetGenres}, cached for days: the list almost never changes.
 * @returns TMDB's movie genres.
 */
export async function cachedGetGenres(): Promise<Genre[]> {
  "use cache";
  cacheLife("days");
  return tmdbGetGenres();
}

/**
 * {@link tmdbGetMovie}, cached for hours: movie details change rarely.
 * @param tmdbId - TMDB's movie id, already validated.
 * @returns The movie page data from TMDB.
 */
export async function cachedGetMovie(tmdbId: number): Promise<CatalogMovieDetails> {
  "use cache";
  cacheLife("hours");
  return tmdbGetMovie(tmdbId);
}
