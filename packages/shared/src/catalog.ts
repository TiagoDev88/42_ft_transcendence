// The parameters of the catalog routes (#218, Advanced search #13):
// GET /api/catalog/search and GET /api/catalog/explore. Contract:
// docs/api/web_routes.md, "Catalog". Shared with the frontend, so the
// Discover page can use the same rules.
// The query string arrives as text: each number is checked as digits first,
// then converted and checked again, like `listPageSchema` (lists.ts). Each
// message names the allowed values, so the client knows how to fix it.
import * as z from "zod";

/** TMDB refuses page 501 (docs/tmdb/using_tmdb.md, section 5). */
export const CATALOG_MAX_PAGE = 500;

/** The oldest year the Explore filter accepts. */
export const CATALOG_FIRST_YEAR = 1900;

const PAGE_RULE = `Must be a whole number from 1 to ${CATALOG_MAX_PAGE}`;
const QUERY_RULE = "Must be 1 to 100 characters";
const QUERY_CHARACTERS_RULE = "Remove control characters";
const GENRE_RULE = "Must be a genre id from GET /api/catalog/genres";
const YEAR_RULE = `Must be a year from ${CATALOG_FIRST_YEAR} to this year`;
const RATING_RULE = "Must be a number from 0 to 10, with up to two decimals";

/** The sort orders of the Explore page; their hidden rules live in the TMDB client. */
export const catalogSortSchema = z.enum(["recent", "popular", "top"], {
  error: "Must be one of: recent, popular, top",
});

/** `recent`, `popular` or `top`. */
export type CatalogSort = z.infer<typeof catalogSortSchema>;

/** `?page=` of the catalog: "2" → 2, from 1 to 500. */
export const catalogPageSchema = z
  .string({ error: PAGE_RULE })
  .regex(/^[1-9]\d{0,2}$/, { error: PAGE_RULE })
  .transform(Number)
  .pipe(z.int().max(CATALOG_MAX_PAGE, { error: PAGE_RULE }));

/**
 * `?q=` of Search by name and of the search in my lists (#219): trimmed, 1 to
 * 100 characters. No control characters: Postgres refuses the null character
 * in a text, so it would answer 500 instead of 400.
 */
export const searchTextSchema = z
  .string({ error: QUERY_RULE })
  .trim()
  .min(1, { error: QUERY_RULE })
  .max(100, { error: QUERY_RULE })
  .refine((text) => !/\p{Cc}/u.test(text), { error: QUERY_CHARACTERS_RULE });

/** `?genre=` of Explore: a TMDB genre id; the route also checks that it exists. */
export const genreIdSchema = z
  .string({ error: GENRE_RULE })
  .regex(/^[1-9]\d{0,9}$/, { error: GENRE_RULE })
  .transform(Number)
  .pipe(z.int32({ error: GENRE_RULE }));

/** `?year=` of Explore: from 1900 to the current year, read when the request arrives. */
export const yearSchema = z
  .string({ error: YEAR_RULE })
  .regex(/^\d{4}$/, { error: YEAR_RULE })
  .transform(Number)
  .refine((year) => year >= CATALOG_FIRST_YEAR && year <= new Date().getUTCFullYear(), {
    error: YEAR_RULE,
  });

/** `?minRating=` of Explore: TMDB's rating, from 0 to 10, with up to two decimals. */
export const minRatingSchema = z
  .string({ error: RATING_RULE })
  .regex(/^\d{1,2}(\.\d{1,2})?$/, { error: RATING_RULE })
  .transform(Number)
  .pipe(z.number().max(10, { error: RATING_RULE }));

/** `GET /api/catalog/search?q=&page=`. */
export const searchQuerySchema = z.object({
  q: searchTextSchema,
  page: catalogPageSchema.default(1),
});

/** `GET /api/catalog/explore?genre=&year=&minRating=&sort=&page=`: every field optional. */
export const exploreQuerySchema = z.object({
  genre: genreIdSchema.optional(),
  year: yearSchema.optional(),
  minRating: minRatingSchema.optional(),
  sort: catalogSortSchema.default("popular"),
  page: catalogPageSchema.default(1),
});

/** The checked Search parameters. */
export type SearchQuery = z.infer<typeof searchQuerySchema>;

/** The checked Explore parameters. */
export type ExploreQuery = z.infer<typeof exploreQuerySchema>;
