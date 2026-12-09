import assert from "node:assert/strict";
import { test } from "node:test";
import { listPageSchema, listStatusSchema } from "../src/lists.js";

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
