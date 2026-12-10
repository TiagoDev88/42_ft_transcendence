import { connection } from "next/server";

import { docsPageResponse } from "@/lib/api/api-docs";

// Public API documentation (#49): the Swagger UI page. No key and no session
// needed: it only describes the API. Contract: docs/api/public_api_routes.md
export async function GET() {
  // With Cache Components, a GET handler that reads no request data is
  // prerendered at build time. connection() makes it run per request, like
  // the files it loads from /api/docs/{file}.
  await connection();
  return docsPageResponse();
}
