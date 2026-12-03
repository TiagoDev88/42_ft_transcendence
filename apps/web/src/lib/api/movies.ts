import type { MovieDetails } from "@juno/shared";
import { cache } from "react";

import { MOCK_DELAY_MS, mockMovieDetails } from "@/mocks/movies";

// The movie catalog, as in docs/api/web_routes.md (#161).
//
// TODO(#158): read the movie through the backend (GET /api/catalog/movies/{tmdbId}),
// which asks TMDB and adds my list, my rating and the JUNO average.

// The movie page (#90). null when TMDB has no movie with this id (404).
// cache: the page and its <title> ask once per request.
export const getMovie = cache(async (tmdbId: number): Promise<MovieDetails | null> => {
  await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
  return mockMovieDetails.get(tmdbId) ?? null;
});

// "27205" → 27205. Anything else ("abc", "0", "1.5") is not a TMDB id.
export function parseTmdbId(value: string): number | null {
  return /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
}
