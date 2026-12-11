// Unit tests of the order in which a movie's genres are written (#27). Two
// movies saved at the same moment do not block each other only if both follow
// the same order. Real transactions at the same moment are checked by the smoke
// test (lists-api.mjs), but a deadlock there depends on timing.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { genresInLockOrder } from "../src/lib/services/local-title";

const ACTION = { id: 28, name: "Action" };
const COMEDY = { id: 35, name: "Comedy" };
const SCIENCE_FICTION = { id: 878, name: "Science Fiction" };
const MUSIC = { id: 10402, name: "Music" };

test("genres are sorted by the number of their id, whatever order TMDB sends", () => {
  const sorted = [ACTION, COMEDY, SCIENCE_FICTION, MUSIC];
  assert.deepEqual(genresInLockOrder([MUSIC, COMEDY, SCIENCE_FICTION, ACTION]), sorted);
  assert.deepEqual(genresInLockOrder([SCIENCE_FICTION, ACTION, MUSIC, COMEDY]), sorted);
});

test("the movie keeps its own genre order", () => {
  const genres = [MUSIC, ACTION];
  genresInLockOrder(genres);
  assert.deepEqual(genres, [MUSIC, ACTION]);
});
