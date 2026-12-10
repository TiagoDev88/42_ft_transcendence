import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { API_KEY_HEADER, authenticateApiKey } from "../src/lib/api/api-key-auth";
import { DOCS_FILE_NAMES, docsFileResponse, docsPageResponse } from "../src/lib/api/api-docs";
import { openApiDocument } from "../src/lib/api/openapi";

// The OpenAPI document (#49) against the contract it describes,
// docs/api/public_api_routes.md, and against the route files. If someone adds
// a route, a method or a status to the contract and forgets the document (or
// the other way round), this test fails.

const CONTRACT = readFileSync(new URL("../../../docs/api/public_api_routes.md", import.meta.url), "utf8");
const APP_DIR = new URL("../src/app", import.meta.url);

type Operation = { method: string; path: string; statuses: Set<string> };

/** "GET /api/lists/{status}" → statuses, from the contract's route sections. */
function contractOperations(): Map<string, Operation> {
  const operations = new Map<string, Operation>();
  // Each route is a "## `METHOD /path`" section with an "Output (success)" and an "Errors" line.
  const sections = CONTRACT.split(/^## /m).slice(1);
  for (const section of sections) {
    const heading = /^`(GET|POST|PUT|DELETE) (\/api\/[^`]+)`/.exec(section);
    if (!heading) continue;
    const [, method, path] = heading;
    const statuses = new Set<string>();
    for (const label of ["Output (success)", "Errors"]) {
      const line = section.split("\n").find((l) => l.startsWith(`- **${label}:**`));
      assert.ok(line, `${method} ${path}: no "${label}" line in the contract`);
      for (const code of line.match(/\b[1-5]\d\d\b/g) ?? []) statuses.add(code);
    }
    operations.set(`${method} ${path}`, { method, path, statuses });
  }
  return operations;
}

/** The same, from the OpenAPI document. */
function specOperations(): Map<string, Operation> {
  const operations = new Map<string, Operation>();
  for (const [path, item] of Object.entries(openApiDocument.paths)) {
    for (const [method, operation] of Object.entries(item)) {
      const statuses = new Set(Object.keys((operation as { responses: object }).responses));
      operations.set(`${method.toUpperCase()} ${path}`, { method: method.toUpperCase(), path, statuses });
    }
  }
  return operations;
}

test("the contract has the 7 Public API routes (the parser still reads it)", () => {
  assert.deepEqual([...contractOperations().keys()].sort(), [
    "DELETE /api/lists/{status}/movies/{tmdbId}",
    "DELETE /api/movies/{tmdbId}/rating",
    "GET /api/lists",
    "GET /api/lists/{status}",
    "GET /api/movies/{tmdbId}",
    "POST /api/lists/{status}/movies",
    "PUT /api/movies/{tmdbId}/rating",
  ]);
});

test("the document has exactly the contract's routes and methods", () => {
  assert.deepEqual([...specOperations().keys()].sort(), [...contractOperations().keys()].sort());
});

test("every status of the contract is in the document, and nothing else but 500", () => {
  const spec = specOperations();
  for (const [key, contract] of contractOperations()) {
    const documented = spec.get(key)!.statuses;
    for (const status of contract.statuses) {
      assert.ok(documented.has(status), `${key}: ${status} is in the contract, not in the document`);
    }
    // 500 is in the contract's Errors table for every route ("a bug on our side").
    for (const status of documented) {
      assert.ok(
        contract.statuses.has(status) || status === "500",
        `${key}: ${status} is in the document, not in the contract`,
      );
    }
  }
});

test("POST to a list documents 201 (new) and 200 (moved)", () => {
  const responses = openApiDocument.paths["/api/lists/{status}/movies"].post.responses;
  assert.match(responses[201].description, /none/);
  assert.match(responses[200].description, /moved/);
});

test("every documented route has a route file that exports its method", () => {
  for (const { method, path } of specOperations().values()) {
    // /api/lists/{status} → src/app/api/lists/[status]/route.ts
    const file = new URL(`.${path.replace(/\{(\w+)\}/g, "[$1]")}/route.ts`, `${APP_DIR}/`);
    assert.ok(existsSync(file), `${method} ${path}: no ${file.pathname}`);
    const source = readFileSync(file, "utf8");
    assert.match(source, new RegExp(`export (const|async function) ${method}\\b`), `${method} ${path}: not exported`);
    assert.match(source, /withApiKey\(/, `${method} ${path}: not wrapped in withApiKey`);
  }
});

test("every $ref points to something in the document", () => {
  const json = JSON.stringify(openApiDocument);
  const refs = [...json.matchAll(/"\$ref":"#\/([^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length > 0);
  for (const ref of new Set(refs)) {
    let node: unknown = openApiDocument;
    for (const part of ref.split("/")) {
      node = (node as Record<string, unknown> | undefined)?.[part];
    }
    assert.ok(node, `#/${ref} does not exist`);
  }
});

test("OpenAPI 3.1, key in the x-api-key header for every route", () => {
  assert.equal(openApiDocument.openapi, "3.1.0");
  const scheme = openApiDocument.components.securitySchemes.ApiKey;
  assert.equal(scheme.type, "apiKey");
  assert.equal(scheme.in, "header");
  assert.equal(scheme.name, API_KEY_HEADER);
  assert.deepEqual(openApiDocument.security, [{ ApiKey: [] }]);
  assert.match(openApiDocument.info.description, /\/settings\/api-keys/);
});

test("the 401 examples are the messages withApiKey sends", async () => {
  const store = { findByHash: async () => null, markUsed: async () => {} };
  const examples = openApiDocument.components.responses.Unauthorized.content["application/json"].examples;

  const missing = (await authenticateApiKey(new Request("https://localhost/api/lists"), store)) as Response;
  assert.deepEqual(await missing.json(), examples.missing.value);

  const wrong = new Request("https://localhost/api/lists", { headers: { [API_KEY_HEADER]: "juno_wrong" } });
  const invalid = (await authenticateApiKey(wrong, store)) as Response;
  assert.deepEqual(await invalid.json(), examples.invalid.value);
});

test("GET /api/docs/openapi.json serves the document", async () => {
  const response = await docsFileResponse("openapi.json");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/json");
  assert.deepEqual(await response.json(), JSON.parse(JSON.stringify(openApiDocument)));
});

test("Swagger UI's files come from the npm package (works offline)", async () => {
  for (const name of ["swagger-ui.css", "swagger-ui-bundle.js"]) {
    const response = await docsFileResponse(name);
    assert.equal(response.status, 200, name);
    assert.ok((await response.text()).length > 10_000, `${name} looks empty`);
  }
  const init = await (await docsFileResponse("swagger-init.js")).text();
  assert.match(init, /url: "\/api\/docs\/openapi.json"/);
  assert.match(init, /validatorUrl: null/);
  assert.match(init, /queryConfigEnabled: false/);
});

test("any other name under /api/docs/ is 404 and never reaches the disk", async () => {
  assert.deepEqual(DOCS_FILE_NAMES.sort(), ["openapi.json", "swagger-init.js", "swagger-ui-bundle.js", "swagger-ui.css"]);
  for (const name of ["", "index.html", "package.json", "../package.json", "..%2Fpackage.json", "__proto__", "constructor", "toString", "swagger-ui.js"]) {
    const response = await docsFileResponse(name);
    assert.equal(response.status, 404, name);
  }
});

test("the page loads only our own scripts, with no inline script", async () => {
  const response = docsPageResponse();
  assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
  const csp = response.headers.get("content-security-policy") ?? "";
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /connect-src 'self'(;|$)/);
  assert.match(csp, /frame-ancestors 'none'/);

  const html = await response.text();
  const scripts = [...html.matchAll(/<script([^>]*)>/g)].map((m) => m[1]);
  assert.deepEqual(scripts, [' src="/api/docs/swagger-ui-bundle.js"', ' src="/api/docs/swagger-init.js"']);
  assert.doesNotMatch(html, /https?:\/\//, "the page loads nothing from another origin");
});
