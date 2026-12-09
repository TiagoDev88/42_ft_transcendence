import assert from "node:assert/strict";
import { test } from "node:test";
import { toApiErrors } from "../src/errors.js";
import { listPageSchema, listQuerySchema, listStatusSchema } from "../src/lists.js";

test("list status accepts the four lists", () => {
  for (const status of ["to_be_watched", "watching", "watched", "dropped"]) {
    assert.equal(listStatusSchema.parse(status), status);
  }
});

test("list status rejects anything else", () => {
  for (const status of ["favorites", "Watched", "to be watched", ""]) {
    assert.equal(listStatusSchema.safeParse(status).success, false);
  }
});

test("list status error uses the contract message", () => {
  const result = listStatusSchema.safeParse("favorites");
  assert.equal(result.error?.issues[0]?.message, "Unknown list");
});

test("page turns text into a number", () => {
  assert.equal(listPageSchema.parse("2"), 2);
});

test("page rejects zero, negatives, decimals, text and huge numbers", () => {
  for (const page of ["0", "-1", "1.5", "abc", "01", "", "99999999999"]) {
    assert.equal(listPageSchema.safeParse(page).success, false);
  }
});

test("page accepts up to 1000", () => {
  assert.equal(listPageSchema.parse("1000"), 1000);
  assert.equal(listPageSchema.safeParse("1001").success, false);
});

test("page: a huge number gets the same message as any wrong page", () => {
  for (const page of ["1001", "10000", "99999999999999999999"]) {
    assert.equal(listPageSchema.safeParse(page).error?.issues[0]?.message, "Must be a whole number from 1");
  }
});

test("list query with no parameters is the last change first, page 1, no filters", () => {
  assert.deepEqual(listQuerySchema.parse({}), { sort: "updated", page: 1 });
});

test("list query reads every parameter, trimmed and as numbers", () => {
  assert.deepEqual(
    listQuerySchema.parse({ q: "  dune ", genre: "878", sort: "release", page: "2" }),
    { q: "dune", genre: 878, sort: "release", page: 2 },
  );
});

test("list query: one error per wrong parameter, all together", () => {
  const result = listQuerySchema.safeParse({ q: "   ", genre: "abc", sort: "oldest", page: "0" });
  assert.equal(result.success, false);
  assert.deepEqual(toApiErrors(result.error!).errors, {
    q: "Must be 1 to 100 characters",
    genre: "Must be a genre id from GET /api/catalog/genres",
    sort: "Must be one of: updated, name, release",
    page: "Must be a whole number from 1",
  });
});

test("list query refuses an empty parameter instead of ignoring it", () => {
  for (const field of ["q", "genre", "sort", "page"]) {
    const result = listQuerySchema.safeParse({ [field]: "" });
    assert.deepEqual(result.error?.issues.map((issue) => issue.path[0]), [field]);
  }
});

test("list query uses the search text rule of the catalog: no control characters", () => {
  const result = listQuerySchema.safeParse({ q: "\u0000" });
  assert.equal(result.error?.issues[0]?.message, "Remove control characters");
});
