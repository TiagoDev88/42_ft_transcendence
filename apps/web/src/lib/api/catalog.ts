import type { CatalogSort, Genre, MovieSummary, Paginated } from "@juno/shared";

import { mockCatalog, mockGenres } from "@/mocks/catalog";
import { MOCK_DELAY_MS } from "@/mocks/movies";

// The TMDB catalog, as in docs/api/web_routes.md (#161).
//
// TODO(#158): call the route handlers instead of the mocks:
//   GET /api/catalog/search?q=&page=                              searchMovies
//   GET /api/catalog/explore?genre=&year=&minRating=&sort=&page=  exploreMovies
//   GET /api/catalog/genres                                       getGenres

export const CATALOG_PAGE_SIZE = 20;
// TMDB refuses page 501 (#161, Pagination).
export const CATALOG_MAX_PAGE = 500;

export type ExploreFilters = {
  genre: number | null;
  year: number | null;
  // TMDB's rating, 0 to 10.
  minRating: number | null;
  sort: CatalogSort;
};

const wait = () => new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));

function paginate(all: MovieSummary[], page: number): Paginated<MovieSummary> {
  const start = (page - 1) * CATALOG_PAGE_SIZE;
  return {
    page,
    totalPages: Math.min(CATALOG_MAX_PAGE, Math.ceil(all.length / CATALOG_PAGE_SIZE)),
    totalResults: all.length,
    results: all.slice(start, start + CATALOG_PAGE_SIZE),
  };
}

export async function getGenres(): Promise<Genre[]> {
  return mockGenres;
}

// Search by title. TMDB orders by relevance and takes no filters or sorting.
export async function searchMovies(q: string, page: number): Promise<Paginated<MovieSummary>> {
  await wait();
  const words = q.toLowerCase();
  return paginate(
    mockCatalog.filter((m) => m.title.toLowerCase().includes(words)),
    page,
  );
}

// Browse with filters and sorting (the Advanced search module).
export async function exploreMovies(filters: ExploreFilters, page: number): Promise<Paginated<MovieSummary>> {
  await wait();
  const year = (m: MovieSummary) => Number(m.releaseDate?.slice(0, 4));
  const found = mockCatalog.filter(
    (m) =>
      (filters.genre === null || m.genreIds.includes(filters.genre)) &&
      (filters.year === null || year(m) === filters.year) &&
      (filters.minRating === null || (m.voteAverage ?? 0) >= filters.minRating),
  );
  if (filters.sort === "top") found.sort((a, b) => (b.voteAverage ?? 0) - (a.voteAverage ?? 0));
  if (filters.sort === "recent") found.sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""));
  return paginate(found, page);
}
