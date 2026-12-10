import { withApiKey } from "@/lib/api/api-key-auth";
import { rateMovieHandler, removeRatingHandler } from "@/lib/api/public-api";

// Public API (#48): set, change or remove my rating of a movie.
// Contract: docs/api/public_api_routes.md
export const PUT = withApiKey(rateMovieHandler());
export const DELETE = withApiKey(removeRatingHandler());
