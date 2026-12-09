// Unit tests of the Explore filters → TMDB discover parameters (#172, #13).
// TMDB ignores unknown parameters silently (using_tmdb.md, section 6), so a
// typo in a parameter name would only show here.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MIN_VOTES_FOR_RATING,
  discoverParams,
  type DiscoverFilters,
} from "../src/lib/tmdb-api/discover-params";

const TODAY = "2026-12-07";

const noFilters: DiscoverFilters = { genre: null, year: null, minRating: null, sort: "popular" };

test("popular with no filters sends only the page and the sort order", () => {
  assert.deepEqual(discoverParams(noFilters, 3, TODAY), {
    page: 3,
    sort_by: "popularity.desc",
    with_genres: undefined,
    primary_release_year: undefined,
    "vote_average.gte": undefined,
    "vote_count.gte": undefined,
    "primary_release_date.lte": undefined,
  });
});

test("recent hides unreleased movies and needs 50 votes", () => {
  const params = discoverParams({ ...noFilters, sort: "recent" }, 1, TODAY);
  assert.equal(params.sort_by, "primary_release_date.desc");
  assert.equal(params["primary_release_date.lte"], TODAY);
  assert.equal(params["vote_count.gte"], 50);
});

test("top needs 1000 votes", () => {
  const params = discoverParams({ ...noFilters, sort: "top" }, 1, TODAY);
  assert.equal(params.sort_by, "vote_average.desc");
  assert.equal(params["vote_count.gte"], 1000);
  assert.equal(params["primary_release_date.lte"], undefined);
});

test("genre and year use TMDB's parameter names", () => {
  const params = discoverParams({ ...noFilters, genre: 35, year: 2010 }, 1, TODAY);
  assert.equal(params.with_genres, 35);
  assert.equal(params.primary_release_year, 2010);
});

test("a minimum rating also needs 50 votes", () => {
  const params = discoverParams({ ...noFilters, minRating: 7 }, 1, TODAY);
  assert.equal(params["vote_average.gte"], 7);
  assert.equal(params["vote_count.gte"], MIN_VOTES_FOR_RATING);
});

test("a minimum rating of 0 is still a filter", () => {
  const params = discoverParams({ ...noFilters, minRating: 0 }, 1, TODAY);
  assert.equal(params["vote_average.gte"], 0);
  assert.equal(params["vote_count.gte"], MIN_VOTES_FOR_RATING);
});

test("when top and a minimum rating both set votes, the higher minimum wins", () => {
  const params = discoverParams({ ...noFilters, sort: "top", minRating: 7 }, 1, TODAY);
  assert.equal(params["vote_count.gte"], 1000);
});
