// Unit tests of the catalog parameters (#218): limits, defaults and the
// messages of the contract. Run with `npm test -w @juno/shared`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { toApiErrors } from "../src/errors.js";
import {
  catalogPageSchema,
  exploreQuerySchema,
  minRatingSchema,
  searchQuerySchema,
  yearSchema,
} from "../src/catalog.js";

const thisYear = new Date().getUTCFullYear();

/** The 400 body the route would send for these parameters. */
function errorsOf(schema: typeof searchQuerySchema | typeof exploreQuerySchema, input: object) {
  const result = schema.safeParse(input);
  assert.equal(result.success, false, `expected invalid: ${JSON.stringify(input)}`);
  return toApiErrors(result.error!).errors;
}

test("page turns text into a number, from 1 to 500", () => {
  assert.equal(catalogPageSchema.parse("1"), 1);
  assert.equal(catalogPageSchema.parse("500"), 500);
});

test("page rejects 501, zero, signs, decimals, text and leading zeros", () => {
  for (const page of ["501", "0", "-1", "1.5", "abc", "01", "", "99999999999"]) {
    assert.equal(catalogPageSchema.safeParse(page).success, false, page);
  }
});

test("search needs q, trimmed, 1 to 100 characters", () => {
  assert.deepEqual(searchQuerySchema.parse({ q: "  dune  " }), { q: "dune", page: 1 });
  assert.deepEqual(errorsOf(searchQuerySchema, {}), { q: "Must be 1 to 100 characters" });
  assert.deepEqual(errorsOf(searchQuerySchema, { q: "   " }), { q: "Must be 1 to 100 characters" });
  assert.deepEqual(errorsOf(searchQuerySchema, { q: "a".repeat(101) }), { q: "Must be 1 to 100 characters" });
});

test("search rejects control characters, which Postgres cannot store as text", () => {
  for (const q of ["\u0000", "du\u0000ne", "du\nne", "du\tne"]) {
    assert.deepEqual(errorsOf(searchQuerySchema, { q }), { q: "Remove control characters" });
  }
});

test("search accepts accents, other scripts, emoji and symbols", () => {
  for (const q of ["amélie", "千と千尋", "🎬", "50%", "' OR 1=1 --"]) {
    assert.equal(searchQuerySchema.parse({ q }).q, q);
  }
});

test("explore with no parameters is popular, page 1, no filters", () => {
  assert.deepEqual(exploreQuerySchema.parse({}), { sort: "popular", page: 1 });
});

test("explore reads every filter", () => {
  assert.deepEqual(
    exploreQuerySchema.parse({ genre: "35", year: "2019", minRating: "7.5", sort: "top", page: "3" }),
    { genre: 35, year: 2019, minRating: 7.5, sort: "top", page: 3 },
  );
});

test("an unknown sort names the allowed values, under our field name", () => {
  assert.deepEqual(errorsOf(exploreQuerySchema, { sort: "oldest" }), {
    sort: "Must be one of: recent, popular, top",
  });
});

test("the demo's invalid values give one error each, all together", () => {
  assert.deepEqual(
    Object.keys(errorsOf(exploreQuerySchema, { sort: "oldest", minRating: "11", page: "501" })).sort(),
    ["minRating", "page", "sort"],
  );
});

test("year goes from 1900 to the current year", () => {
  assert.equal(yearSchema.parse("1900"), 1900);
  assert.equal(yearSchema.parse(String(thisYear)), thisYear);
  for (const year of ["1899", "1800", String(thisYear + 1), "20199", "abc"]) {
    assert.equal(yearSchema.safeParse(year).success, false, year);
  }
});

test("minRating goes from 0 to 10, with up to two decimals", () => {
  for (const [text, value] of [["0", 0], ["7", 7], ["7.5", 7.5], ["10", 10]] as const) {
    assert.equal(minRatingSchema.parse(text), value);
  }
  for (const rating of ["11", "10.5", "-1", "7.123", "abc", ""]) {
    assert.equal(minRatingSchema.safeParse(rating).success, false, rating);
  }
});

test("genre must be a positive whole number", () => {
  assert.equal(exploreQuerySchema.parse({ genre: "878" }).genre, 878);
  for (const genre of ["0", "-5", "abc", "1.5", "99999999999"]) {
    assert.deepEqual(Object.keys(errorsOf(exploreQuerySchema, { genre })), ["genre"], genre);
  }
});
