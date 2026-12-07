import { withApiKey } from "@/lib/api/api-key-auth";
import { listHandler } from "@/lib/api/public-api";

// Public API (#47): one page of one of my lists. Contract: docs/api/public_api_routes.md
export const GET = withApiKey(listHandler());
