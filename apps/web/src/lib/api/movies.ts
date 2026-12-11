import "server-only";
import type { MovieDetails } from "@juno/shared";
import { cache } from "react";

import { getInternal } from "@/lib/api/internal-api";

// The movie page (#90), from GET /api/catalog/movies/{tmdbId} (#205,
// docs/api/web_routes.md): TMDB's data plus my list, my rating and the JUNO
// average. Through HTTP, not the service: see internal-api.ts.

// null when TMDB has no movie with this id (the page answers 404). Other
// failures (TMDB down, too many requests) throw: the error page offers Try again.
// cache: the page and its <title> ask once per request.
export const getMovie = cache(async (tmdbId: number): Promise<MovieDetails | null> => {
  const result = await getInternal<MovieDetails>(`/api/catalog/movies/${tmdbId}`);
  if (result.ok) return result.data;
  if (result.status === 404) return null;
  throw new Error(`Movie ${tmdbId}: ${result.status} ${result.message}`);
});

// "27205" → 27205. Anything else ("abc", "0", "1.5") is not a TMDB id.
export function parseTmdbId(value: string): number | null {
  return /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
}
