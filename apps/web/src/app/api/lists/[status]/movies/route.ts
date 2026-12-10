import { withApiKey } from "@/lib/api/api-key-auth";
import { addToListHandler } from "@/lib/api/public-api";

// Public API (#48): put a movie in one of my lists, or move it there.
// Contract: docs/api/public_api_routes.md
export const POST = withApiKey(addToListHandler());
