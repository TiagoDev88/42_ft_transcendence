import "server-only";
import type { CatalogSort, Genre, MovieSummary, Paginated } from "@juno/shared";

import { getInternal, type InternalResult } from "@/lib/api/internal-api";

// The TMDB catalog for Discover and the Overview (#95), from the routes of
// #217 (docs/api/web_routes.md "Catalog"), with my list and my rating on each
// card. Through HTTP, not the services: see internal-api.ts.

export type ExploreFilters = {
  genre: number | null;
  year: number | null;
  // TMDB's rating, 0 to 10.
  minRating: number | null;
  sort: CatalogSort;
};

// A page of movies, or an empty page and the reason (TMDB down, too many
// requests, unknown genre) for the page to show instead of the results.
export type CatalogPage = Paginated<MovieSummary> & { error: string | null };

function toPage(result: InternalResult<Paginated<MovieSummary>>, page: number): CatalogPage {
  if (result.ok) return { ...result.data, error: null };
  return { page, totalPages: 0, totalResults: 0, results: [], error: result.message };
}

// TMDB's 19 movie genres. An empty list when TMDB is down: the filters and
// the genre names hide, the rest of the page works.
export async function getGenres(): Promise<Genre[]> {
  const result = await getInternal<Genre[]>("/api/catalog/genres");
  return result.ok ? result.data : [];
}

// Search by title. TMDB orders by relevance and takes no filters or sorting.
export async function searchMovies(q: string, page: number): Promise<CatalogPage> {
  const query = new URLSearchParams({ q, page: String(page) });
  return toPage(await getInternal(`/api/catalog/search?${query}`), page);
}

// Browse with filters and sorting (the Advanced search module).
export async function exploreMovies(filters: ExploreFilters, page: number): Promise<CatalogPage> {
  const query = new URLSearchParams({ sort: filters.sort, page: String(page) });
  if (filters.genre !== null) query.set("genre", String(filters.genre));
  if (filters.year !== null) query.set("year", String(filters.year));
  if (filters.minRating !== null) query.set("minRating", String(filters.minRating));
  return toPage(await getInternal(`/api/catalog/explore?${query}`), page);
}
