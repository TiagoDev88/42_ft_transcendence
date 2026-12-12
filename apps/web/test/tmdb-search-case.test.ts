// Unit tests of the capitals in a TMDB search (#13): which letters are lowered
// before the text becomes the cache key. That both spellings share one cache
// entry is checked by the smoke test (catalog-api.mjs, checkCache).
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lowerAToZ } from "../src/lib/tmdb-api/cached";

test("capitals from A to Z are lowered", () => {
  assert.equal(lowerAToZ("DUNE"), "dune");
});

test("other alphabets stay as they are, because TMDB would not match them in lower case", () => {
  assert.equal(lowerAToZ("İstanbul"), "İstanbul");
  assert.equal(lowerAToZ("ΟΔΟΣ"), "ΟΔΟΣ");
});
