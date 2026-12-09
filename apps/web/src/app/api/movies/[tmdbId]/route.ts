import { withApiKey } from "@/lib/api/api-key-auth";
import { movieHandler } from "@/lib/api/public-api";

// Public API (#47): a movie, as on the website's movie page, with my status and
// rating. Contract: docs/api/public_api_routes.md
export const GET = withApiKey(movieHandler());
