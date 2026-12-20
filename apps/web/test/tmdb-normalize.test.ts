// Unit tests of the conversion from TMDB's JSON to our shapes (#172).
// The fake answers copy the empty values seen in the PoC (using_tmdb.md,
// section 5): `null` poster, "" release date, runtime 0, no genres.
// Run with `npm test -w @juno/web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CATALOG_MAX_PAGE } from "@juno/shared";
import {
  CAST_LIMIT,
  emptyToNull,
  toCatalogMovie,
  toCatalogMovieDetails,
  toCatalogPage,
  zeroToNull,
  type TmdbMovieDetails,
  type TmdbMovieResult,
} from "../src/lib/tmdb-api/normalize";

const inception: TmdbMovieResult = {
  id: 27205,
  title: "Inception",
  poster_path: "/inception.jpg",
  release_date: "2010-07-15",
  genre_ids: [28, 878],
  vote_average: 8.4,
};

const unreleased: TmdbMovieResult = {
  id: 1,
  title: "Announced Movie",
  poster_path: null,
  release_date: "",
  genre_ids: [],
  vote_average: 0,
};

function movieDetails(overrides: Partial<TmdbMovieDetails> = {}): TmdbMovieDetails {
  return {
    id: 27205,
    title: "Inception",
    original_title: "Inception",
    poster_path: "/inception.jpg",
    backdrop_path: "/backdrop.jpg",
    release_date: "2010-07-15",
    overview: "A thief who steals secrets through dreams.",
    runtime: 148,
    vote_average: 8.4,
    genres: [{ id: 28, name: "Action" }],
    credits: {
      cast: [{ name: "Leonardo DiCaprio", character: "Cobb", profile_path: "/leo.jpg" }],
      crew: [{ name: "Christopher Nolan", job: "Director" }],
    },
    ...overrides,
  };
}

test("emptyToNull turns empty or missing text into null", () => {
  assert.equal(emptyToNull(""), null);
  assert.equal(emptyToNull(null), null);
  assert.equal(emptyToNull(undefined), null);
  assert.equal(emptyToNull("/abc.jpg"), "/abc.jpg");
});

test("zeroToNull turns 0 or a missing number into null", () => {
  assert.equal(zeroToNull(0), null);
  assert.equal(zeroToNull(null), null);
  assert.equal(zeroToNull(undefined), null);
  assert.equal(zeroToNull(148), 148);
});

test("a search result uses our field names", () => {
  assert.deepEqual(toCatalogMovie(inception), {
    tmdbId: 27205,
    title: "Inception",
    posterPath: "/inception.jpg",
    releaseDate: "2010-07-15",
    genreIds: [28, 878],
    voteAverage: 8.4,
  });
});

test("a search result with TMDB's empty values gets null", () => {
  assert.deepEqual(toCatalogMovie(unreleased), {
    tmdbId: 1,
    title: "Announced Movie",
    posterPath: null,
    releaseDate: null,
    genreIds: [],
    voteAverage: null,
  });
});

test("a page keeps TMDB's numbers and converts every result", () => {
  const page = toCatalogPage({
    page: 2,
    results: [inception, unreleased],
    total_pages: 3,
    total_results: 45,
  });
  assert.equal(page.page, 2);
  assert.equal(page.totalPages, 3);
  assert.equal(page.totalResults, 45);
  assert.deepEqual(page.results.map((movie) => movie.tmdbId), [27205, 1]);
});

test("totalPages never goes above 500, the last page TMDB accepts", () => {
  const page = toCatalogPage({ page: 1, results: [], total_pages: 1001, total_results: 20012 });
  assert.equal(page.totalPages, CATALOG_MAX_PAGE);
});

test("a page with no results has 0 pages, although TMDB says 1", () => {
  for (const number of [1, 2, 3]) {
    const page = toCatalogPage({ page: number, results: [], total_pages: 1, total_results: 0 });
    assert.equal(page.totalPages, 0);
    assert.equal(page.totalResults, 0);
    assert.deepEqual(page.results, []);
  }
});

test("a page after the last one keeps TMDB's page count", () => {
  const page = toCatalogPage({ page: 5, results: [], total_pages: 2, total_results: 24 });
  assert.equal(page.totalPages, 2);
});

test("the movie page uses our field names", () => {
  const movie = toCatalogMovieDetails(movieDetails());
  assert.equal(movie.tmdbId, 27205);
  assert.equal(movie.originalTitle, "Inception");
  assert.equal(movie.backdropPath, "/backdrop.jpg");
  assert.equal(movie.runtimeMinutes, 148);
  assert.deepEqual(movie.genres, [{ id: 28, name: "Action" }]);
  assert.deepEqual(movie.directors, ["Christopher Nolan"]);
  assert.deepEqual(movie.cast, [
    { name: "Leonardo DiCaprio", character: "Cobb", profilePath: "/leo.jpg" },
  ]);
});

test("the movie page turns TMDB's empty values into null", () => {
  const movie = toCatalogMovieDetails(
    movieDetails({
      poster_path: null,
      backdrop_path: null,
      release_date: "",
      overview: "",
      runtime: 0,
      vote_average: 0,
      genres: [],
    }),
  );
  assert.equal(movie.posterPath, null);
  assert.equal(movie.backdropPath, null);
  assert.equal(movie.releaseDate, null);
  assert.equal(movie.overview, null);
  assert.equal(movie.runtimeMinutes, null);
  assert.equal(movie.voteAverage, null);
  assert.deepEqual(movie.genres, []);
});

test("directors come from the crew, without other jobs or repeated names", () => {
  const movie = toCatalogMovieDetails(
    movieDetails({
      credits: {
        cast: [],
        crew: [
          { name: "Lana Wachowski", job: "Director" },
          { name: "Lana Wachowski", job: "Director" },
          { name: "Lilly Wachowski", job: "Director" },
          { name: "Bill Pope", job: "Director of Photography" },
        ],
      },
    }),
  );
  assert.deepEqual(movie.directors, ["Lana Wachowski", "Lilly Wachowski"]);
});

test("a movie with no director has an empty list", () => {
  const movie = toCatalogMovieDetails(movieDetails({ credits: { cast: [], crew: [] } }));
  assert.deepEqual(movie.directors, []);
});

test("the cast keeps the first 10 actors, in TMDB's order", () => {
  const cast = Array.from({ length: 12 }, (_, index) => ({
    name: `Actor ${index + 1}`,
    character: `Role ${index + 1}`,
    profile_path: null,
  }));
  const movie = toCatalogMovieDetails(movieDetails({ credits: { cast, crew: [] } }));
  assert.equal(movie.cast.length, CAST_LIMIT);
  assert.equal(movie.cast[0]?.name, "Actor 1");
  assert.equal(movie.cast[9]?.name, "Actor 10");
});

test("an actor with an unknown role or photo gets null", () => {
  const movie = toCatalogMovieDetails(
    movieDetails({
      credits: { cast: [{ name: "Extra", character: "", profile_path: null }], crew: [] },
    }),
  );
  assert.deepEqual(movie.cast, [{ name: "Extra", character: null, profilePath: null }]);
});
