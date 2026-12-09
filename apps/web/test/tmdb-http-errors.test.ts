// Unit tests of the HTTP answers to TMDB errors (#205, web_routes.md
// "Errors"): the status and the exact body that the browser and the Public
// API receive. Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { TmdbError } from "../src/lib/tmdb-api/errors";
import { tmdbErrorResponse } from "../src/lib/tmdb-api/http-errors";

test("a missing movie answers 404 under the tmdbId field", async () => {
  const response = tmdbErrorResponse(new TmdbError("not_found", "/movie/999999999", 404));
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { errors: { tmdbId: "Movie not found" } });
});

test("TMDB down or our token rejected answers 502, with no field to blame", async () => {
  const response = tmdbErrorResponse(new TmdbError("unavailable", "/movie/27205", 401));
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { errors: { _: "Catalog unavailable, try again" } });
});

test("too many requests answers 503, with no field to blame", async () => {
  const response = tmdbErrorResponse(new TmdbError("busy", "/search/movie", 429));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { errors: { _: "Too many requests, try again later" } });
});
