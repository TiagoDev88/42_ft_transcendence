// Unit tests of the merge of my list and rating into a catalog page (#218).
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { withMyData, type MyMovieData } from "../src/lib/services/my-movie-data";

const card = (tmdbId: number) => ({
  tmdbId,
  title: `Movie ${tmdbId}`,
  posterPath: null,
  releaseDate: null,
  genreIds: [],
  voteAverage: null,
});

const page = { page: 2, totalPages: 7, totalResults: 130, results: [card(1), card(2), card(3)] };

test("a movie in my lists shows my status and my rating", () => {
  const mine = new Map<number, MyMovieData>([[2, { myStatus: "watched", myRating: 4 }]]);
  const result = withMyData(page, mine);
  assert.deepEqual(
    result.results.map((movie) => [movie.tmdbId, movie.myStatus, movie.myRating]),
    [[1, null, null], [2, "watched", 4], [3, null, null]],
  );
});

test("a movie in a list but not rated keeps a null rating", () => {
  const mine = new Map<number, MyMovieData>([[1, { myStatus: "to_be_watched", myRating: null }]]);
  assert.deepEqual(withMyData(page, mine).results[0], {
    ...card(1),
    myStatus: "to_be_watched",
    myRating: null,
  });
});

test("the page's numbers and order stay as TMDB gave them", () => {
  const result = withMyData(page, new Map());
  assert.equal(result.page, 2);
  assert.equal(result.totalPages, 7);
  assert.equal(result.totalResults, 130);
  assert.deepEqual(result.results.map((movie) => movie.tmdbId), [1, 2, 3]);
});

test("an empty page stays empty", () => {
  const empty = { page: 1, totalPages: 0, totalResults: 0, results: [] };
  assert.deepEqual(withMyData(empty, new Map()), empty);
});
