import type { CatalogSort } from "@juno/shared";

import { CATALOG_MAX_PAGE } from "@/lib/api/catalog";

// Everything Discover shows is in its URL (#95, screens.md):
// /discover?q=dune&page=2, or /discover?genre=18&year=2021&minRating=7&sort=top.
// A search (q) takes no filters or sorting: TMDB ignores them (#161).
export type DiscoverParams = {
  q: string;
  genre: number | null;
  year: number | null;
  minRating: number | null;
  sort: CatalogSort;
  page: number;
};

export const DEFAULT_SORT: CatalogSort = "popular";

export const sortLabel: Record<CatalogSort, string> = {
  popular: "Popular",
  top: "Top rated",
  recent: "Newest",
};

// Minimum TMDB rating choices, out of 10.
export const minRatings = [5, 6, 7, 8];

export const FIRST_YEAR = 1900;
export const currentYear = () => new Date().getFullYear();

type Query = Record<string, string | string[] | undefined>;

function int(value: string | string[] | undefined, min: number, max: number): number | null {
  if (typeof value !== "string" || !/^\d{1,4}$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

// A value that is not valid is ignored, as if it were not in the URL.
export function parseDiscover(query: Query): DiscoverParams {
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const sort = query.sort;
  return {
    q,
    genre: int(query.genre, 1, 99999),
    year: int(query.year, FIRST_YEAR, currentYear()),
    minRating: int(query.minRating, 0, 10),
    sort: sort === "top" || sort === "recent" || sort === "popular" ? sort : DEFAULT_SORT,
    page: int(query.page, 1, CATALOG_MAX_PAGE) ?? 1,
  };
}

// The address of a Discover state. Defaults are left out, so the URL stays short.
export function discoverHref(p: DiscoverParams): string {
  const search = new URLSearchParams();
  if (p.q) {
    search.set("q", p.q);
  } else {
    if (p.genre !== null) search.set("genre", String(p.genre));
    if (p.year !== null) search.set("year", String(p.year));
    if (p.minRating !== null) search.set("minRating", String(p.minRating));
    if (p.sort !== DEFAULT_SORT) search.set("sort", p.sort);
  }
  if (p.page > 1) search.set("page", String(p.page));
  const s = search.toString();
  return s ? `/discover?${s}` : "/discover";
}

export const noFilters = { genre: null, year: null, minRating: null } as const;

export function activeFilterCount(p: DiscoverParams): number {
  return [p.genre, p.year, p.minRating].filter((v) => v !== null).length;
}
