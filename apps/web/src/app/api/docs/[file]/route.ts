import { docsFileResponse } from "@/lib/api/api-docs";

// Public API documentation (#49): the OpenAPI document (openapi.json) and the
// Swagger UI files the page at /api/docs loads. Only a fixed list of names;
// anything else is 404.
export async function GET(_req: Request, ctx: RouteContext<"/api/docs/[file]">) {
  const { file } = await ctx.params;
  return docsFileResponse(file);
}
