import assert from "node:assert/strict";
import { test } from "node:test";
import * as z from "zod";
import { toApiErrors } from "../src/errors.js";
import { listSortSchema, ratingValueSchema } from "../src/lists.js";

test("a rating is a whole number from 1 to 5", () => {
  for (const value of [1, 2, 3, 4, 5]) assert.equal(ratingValueSchema.safeParse(value).success, true);
});

test("other ratings give the contract message under value", () => {
  const schema = z.object({ value: ratingValueSchema });
  for (const value of [0, 6, 4.5, "4", null]) {
    const result = schema.safeParse({ value });
    assert.deepEqual(toApiErrors(result.error!), {
      errors: { value: "Must be a whole number from 1 to 5" },
    });
  }
});

test("sort accepts only updated, name and release", () => {
  for (const sort of ["updated", "name", "release"]) assert.equal(listSortSchema.safeParse(sort).success, true);
  const result = z.object({ sort: listSortSchema }).safeParse({ sort: "rating" });
  assert.deepEqual(toApiErrors(result.error!), {
    errors: { sort: "Must be one of: updated, name, release" },
  });
});
