import type { CatalogSort } from "@juno/shared";
import type { TmdbParams } from "./client";

// Our Explore filters → TMDB's `/discover/movie` parameters (#172, #13).
// TMDB ignores unknown parameters silently (using_tmdb.md, section 6): a typo
// such as `vote_count.gt` would return unfiltered movies with no error, so
// these rules are unit tested.
// Pure: no request, no clock, no `server-only` (the `TmdbParams` import is a
// type only, gone after compilation), so the unit tests import it directly.

/** Minimum votes for the `minRating` filter: a 10 from one voter does not pass. */
export const MIN_VOTES_FOR_RATING = 50;

/**
 * What one of our sort orders means for TMDB:
 * - `sortBy`: TMDB's `sort_by` value.
 * - `minVotes`: the minimum number of votes (0 = no minimum).
 * - `releasedOnly`: hide movies with a release date after today.
 */
export type SortRule = {
  sortBy: string;
  minVotes: number;
  releasedOnly: boolean;
};

/** The rule of each sort order (using_tmdb.md, section 5). */
export const SORT_RULES: Record<CatalogSort, SortRule> = {
  recent: { sortBy: "primary_release_date.desc", minVotes: 50, releasedOnly: true },
  popular: { sortBy: "popularity.desc", minVotes: 0, releasedOnly: false },
  top: { sortBy: "vote_average.desc", minVotes: 1000, releasedOnly: false },
};

/** Explore filters, as in our contract. `null` means "no filter". */
export type DiscoverFilters = {
  genre: number | null;
  year: number | null;
  minRating: number | null;
  sort: CatalogSort;
};

/**
 * Builds TMDB's discover parameters, with the hidden rules of each sort order:
 * `recent` hides unreleased movies and needs 50 votes, `top` needs 1000 votes,
 * `minRating` needs 50. When two rules set a minimum of votes, the higher wins.
 * @param filters - The Explore filters, already validated.
 * @param page - The page, from 1 to 500.
 * @param today - Today's date as "YYYY-MM-DD"; passed in so the function stays pure.
 * @returns The parameters for `tmdbGet("/discover/movie", ...)`; filters that
 * are not set are `undefined`, so the client leaves them out.
 */
export function discoverParams(filters: DiscoverFilters, page: number, today: string): TmdbParams {
  const sortRules = SORT_RULES[filters.sort];
  const ratingVotes = filters.minRating === null ? 0 : MIN_VOTES_FOR_RATING;
  const minVotes = Math.max(sortRules.minVotes, ratingVotes);

  return {
    page,
    sort_by: sortRules.sortBy,
    with_genres: filters.genre ?? undefined,
    primary_release_year: filters.year ?? undefined,
    "vote_average.gte": filters.minRating ?? undefined,
    "vote_count.gte": minVotes > 0 ? minVotes : undefined,
    "primary_release_date.lte": sortRules.releasedOnly ? today : undefined,
  };
}
