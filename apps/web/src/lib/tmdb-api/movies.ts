import "server-only";
import type { Genre, Paginated } from "@juno/shared";
import { tmdbGet } from "./client";
import { discoverParams, type DiscoverFilters } from "./discover-params";
import {
  toCatalogMovieDetails,
  toCatalogPage,
  type CatalogMovie,
  type CatalogMovieDetails,
  type TmdbGenreList,
  type TmdbMovieDetails,
  type TmdbPage,
} from "./normalize";

// The four TMDB endpoints JUNO uses (#172, using_tmdb.md section 5). Each
// function asks the client and converts the answer with normalize.ts.
// Not cached: the routes import cached.ts; the seed (#140) imports this file,
// because `"use cache"` only works inside Next.js.
// The routes validate every input before calling these functions.

/**
 * Searches movies by title. TMDB orders by relevance and takes no filters.
 * @param query - The text, already trimmed and validated (1 to 100 characters).
 * @param page - The page, from 1 to 500.
 * @returns One page of movie cards.
 * @throws {@link TmdbError} from the client.
 */
export async function tmdbSearchMovies(query: string, page: number): Promise<Paginated<CatalogMovie>> {
  const data = await tmdbGet<TmdbPage>("/search/movie", { query, page });
  return toCatalogPage(data);
}

/**
 * Browses movies with filters and a sort order (the Explore page).
 * @param filters - Genre, year, minimum TMDB rating and sort order.
 * @param page - The page, from 1 to 500.
 * @returns One page of movie cards.
 * @throws {@link TmdbError} from the client.
 */
export async function tmdbDiscoverMovies(
  filters: DiscoverFilters,
  page: number,
): Promise<Paginated<CatalogMovie>> {
  const params = discoverParams(filters, page, today());
  const data = await tmdbGet<TmdbPage>("/discover/movie", params);
  return toCatalogPage(data);
}

/**
 * TMDB's 19 movie genres, for the Explore filter and the `Genre` table.
 * @returns The genres with their TMDB ids and English names.
 * @throws {@link TmdbError} from the client.
 */
export async function tmdbGetGenres(): Promise<Genre[]> {
  const data = await tmdbGet<TmdbGenreList>("/genre/movie/list");
  return data.genres;
}

/**
 * One movie with its credits, in a single request (`append_to_response`).
 * @param tmdbId - TMDB's movie id, already validated.
 * @returns The movie page data from TMDB.
 * @throws {@link TmdbError} `not_found` when TMDB has no such movie.
 */
export async function tmdbGetMovie(tmdbId: number): Promise<CatalogMovieDetails> {
  const data = await tmdbGet<TmdbMovieDetails>(`/movie/${tmdbId}`, {
    append_to_response: "credits",
  });
  return toCatalogMovieDetails(data);
}

/** Today's date as "YYYY-MM-DD" (UTC), the format TMDB expects. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}
