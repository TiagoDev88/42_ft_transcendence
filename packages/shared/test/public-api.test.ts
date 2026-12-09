import assert from "node:assert/strict";
import { test } from "node:test";
import { tmdbIdSchema } from "../src/public-api.js";

// {tmdbId} in the Public API paths (#47): text in, int32 out, 400 otherwise.

test("tmdbId accepts a TMDB id and turns it into a number", () => {
  assert.equal(tmdbIdSchema.parse("27205"), 27205);
});

test("tmdbId accepts 1 and the largest int32", () => {
  assert.equal(tmdbIdSchema.parse("1"), 1);
  assert.equal(tmdbIdSchema.parse("2147483647"), 2147483647);
});

test("tmdbId rejects a number bigger than int32 (the database column)", () => {
  assert.equal(tmdbIdSchema.safeParse("2147483648").success, false);
  assert.equal(tmdbIdSchema.safeParse("99999999999999999999999").success, false);
});

for (const value of ["", "0", "-1", "+5", "1.5", "1e3", "abc", "027205", " 27205", "27205 ", "0x10", "١٢"]) {
  test(`tmdbId rejects ${JSON.stringify(value)}`, () => {
    const result = tmdbIdSchema.safeParse(value);
    assert.equal(result.success, false);
    assert.equal(result.error?.issues[0]?.message, "Invalid TMDB id");
  });
}

test("tmdbId rejects a value that is not text", () => {
  assert.equal(tmdbIdSchema.safeParse(27205).success, false);
  assert.equal(tmdbIdSchema.safeParse(undefined).success, false);
});
