import { readFile } from "node:fs/promises";
import path from "node:path";

import { openApiDocument } from "./openapi";
import { serverErrorResponse } from "./server-error";

// The Public API documentation page (#49, auth D-3): Swagger UI at /api/docs,
// reading the OpenAPI document at /api/docs/openapi.json.
//
// Swagger UI comes from the swagger-ui-dist npm package (exact version in
// package.json), served by our own app: nothing is loaded from the internet,
// so the page works offline at the evaluation.
//
// No API key and no session: the page only describes the API (the same text
// as docs/api/public_api_routes.md, which is in the repo) and holds no user
// data. A key typed in "Authorize" stays in the page's memory
// (persistAuthorization is off) and is sent only to our own routes.

/** The page's address. Linked from the API keys page (/settings/api-keys). */
export const API_DOCS_PATH = "/api/docs";

// Where npm installed swagger-ui-dist. The app runs from apps/web, and npm
// workspaces install packages at the repo root; the standalone build (Docker)
// keeps the same layout under /app.
const SWAGGER_UI_DIR = path.join(process.cwd(), "..", "..", "node_modules", "swagger-ui-dist");

// Starts Swagger UI. A file of its own, not an inline <script>, so the page's
// Content-Security-Policy can allow only scripts from our own origin.
// - validatorUrl: null → no request to validator.swagger.io (offline).
// - queryConfigEnabled: false → ?url= in the address cannot load another spec.
// - persistAuthorization: false → the key is not saved in localStorage.
const INIT_SCRIPT = `window.ui = SwaggerUIBundle({
  url: "${API_DOCS_PATH}/openapi.json",
  dom_id: "#swagger-ui",
  deepLinking: true,
  validatorUrl: null,
  queryConfigEnabled: false,
  persistAuthorization: false,
});
`;

const PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>JUNO Public API</title>
  <link rel="stylesheet" href="${API_DOCS_PATH}/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${API_DOCS_PATH}/swagger-ui-bundle.js"></script>
  <script src="${API_DOCS_PATH}/swagger-init.js"></script>
</body>
</html>
`;

// Only what the page needs, from our own origin. Swagger UI sets inline
// styles and uses data: images for its icons. connect-src 'self': the spec and
// "Try it out" go to our own routes only. nginx adds its own headers too
// (frame-ancestors 'none', nosniff...); the browser applies both policies.
const PAGE_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

/** GET /api/docs: the Swagger UI page. */
export function docsPageResponse(): Response {
  return new Response(PAGE, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": PAGE_CSP,
      "Cache-Control": "no-cache",
    },
  });
}

type DocsFile = { contentType: string; body: () => Promise<string> };

// Swagger UI's files never change while the server runs: read each one once,
// then keep it in memory (about 1.6 MB in all), so the open page cannot make
// the server read the disk on every request. A failed read is not kept: the
// next request tries again.
const swaggerFiles = new Map<string, string>();

async function swaggerFile(name: string): Promise<string> {
  let content = swaggerFiles.get(name);
  if (content === undefined) {
    content = await readFile(path.join(SWAGGER_UI_DIR, name), "utf8");
    swaggerFiles.set(name, content);
  }
  return content;
}

// The only files under /api/docs/. A fixed list: any other name is 404, so
// the path never reaches the file system.
const FILES: Record<string, DocsFile> = {
  "openapi.json": {
    contentType: "application/json",
    body: async () => JSON.stringify(openApiDocument),
  },
  "swagger-init.js": {
    contentType: "text/javascript; charset=utf-8",
    body: async () => INIT_SCRIPT,
  },
  "swagger-ui.css": {
    contentType: "text/css; charset=utf-8",
    body: () => swaggerFile("swagger-ui.css"),
  },
  "swagger-ui-bundle.js": {
    contentType: "text/javascript; charset=utf-8",
    body: () => swaggerFile("swagger-ui-bundle.js"),
  },
};

/** The names served under /api/docs/. Only for the tests. */
export const DOCS_FILE_NAMES = Object.keys(FILES);

/** GET /api/docs/{file}: the spec, Swagger UI's files and the start script. */
export async function docsFileResponse(name: string): Promise<Response> {
  const file = Object.hasOwn(FILES, name) ? FILES[name] : undefined;
  if (!file) {
    return Response.json({ errors: { "_": "Not found" } }, { status: 404 });
  }
  try {
    return new Response(await file.body(), {
      headers: { "Content-Type": file.contentType, "Cache-Control": "no-cache" },
    });
  } catch (error) {
    // e.g. swagger-ui-dist missing from the build: 500 in our format, detail in the log.
    return serverErrorResponse(`GET ${API_DOCS_PATH}/${name}`, error);
  }
}
