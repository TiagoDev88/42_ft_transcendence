// Unit tests of the TMDB error mapping (#172, using_tmdb.md section 11).
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { TmdbError, errorKindFromStatus } from "../src/lib/tmdb-api/errors";

test("404 means the movie does not exist", () => {
  assert.equal(errorKindFromStatus(404), "not_found");
});

test("429 means too many requests", () => {
  assert.equal(errorKindFromStatus(429), "busy");
});

test("our rejected token (401) is unavailable, never a 401 for the browser", () => {
  assert.equal(errorKindFromStatus(401), "unavailable");
});

test("TMDB failures and bugs in our request are unavailable", () => {
  for (const status of [400, 500, 502, 503, 504]) {
    assert.equal(errorKindFromStatus(status), "unavailable", `status ${status}`);
  }
});

test("TmdbError keeps the kind, the path and the status", () => {
  const error = new TmdbError("not_found", "/movie/999999999", 404);
  assert.ok(error instanceof Error);
  assert.equal(error.name, "TmdbError");
  assert.equal(error.kind, "not_found");
  assert.equal(error.path, "/movie/999999999");
  assert.equal(error.status, 404);
  assert.equal(error.message, "TMDB 404 on /movie/999999999");
});

test("TmdbError without an answer says so in its message", () => {
  const error = new TmdbError("unavailable", "/search/movie", null);
  assert.equal(error.status, null);
  assert.equal(error.message, "TMDB no answer on /search/movie");
});
