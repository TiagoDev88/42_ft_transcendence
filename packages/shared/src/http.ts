// Shapes shared by every web route: pagination and errors.
// Contract: docs/api/web_routes.md (#160).

/** One page of results. Catalog routes cap `totalPages` at 500 (TMDB's limit). */
export type Paginated<T> = {
  page: number;
  totalPages: number;
  totalResults: number;
  results: T[];
};

/**
 * Body of every error response.
 * The key is the field name in our contract (e.g. "sort", "tmdbId"),
 * or "_" for an error that belongs to no field (e.g. 401, 502).
 */
export type ApiErrors = {
  errors: Record<string, string>;
};
