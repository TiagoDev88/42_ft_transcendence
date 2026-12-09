import { withApiKey } from "@/lib/api/api-key-auth";
import { allListsHandler } from "@/lib/api/public-api";

// Public API (#47): every movie of my four lists. Contract: docs/api/public_api_routes.md
export const GET = withApiKey(allListsHandler());
