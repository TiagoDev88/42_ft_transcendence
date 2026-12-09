import { withApiKey } from "@/lib/api/api-key-auth";
import { removeFromListHandler } from "@/lib/api/public-api";

// Public API (#48): remove a movie from one of my lists, and my rating of it.
// Contract: docs/api/public_api_routes.md
export const DELETE = withApiKey(removeFromListHandler());
