// Unit tests of the JUNO users' average rating (#205). Run with
// `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { toJunoRating } from "../src/lib/services/juno-rating";

test("a movie nobody rated has no JUNO rating", () => {
  assert.equal(toJunoRating(null, 0), null);
});

test("one rating is the average", () => {
  assert.deepEqual(toJunoRating(5, 1), { average: 5, count: 1 });
});

test("the average is rounded to one decimal", () => {
  assert.deepEqual(toJunoRating(13 / 3, 3), { average: 4.3, count: 3 });
});

test("an average ending in 5 at the second decimal rounds up", () => {
  assert.deepEqual(toJunoRating(4.25, 4), { average: 4.3, count: 4 });
  assert.deepEqual(toJunoRating(1.15, 20), { average: 1.2, count: 20 });
});
