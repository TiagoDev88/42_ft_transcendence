import assert from "node:assert/strict";
import { test } from "node:test";
import { apiKeyIdSchema, createApiKeySchema } from "../src/api-keys.js";

// Name of a new API key: 1 to 40 characters after trimming (#44)

test("create key accepts a valid name", () => {
  const result = createApiKeySchema.safeParse({ name: "My script" });
  assert.equal(result.success, true);
});

test("create key trims the spaces around the name", () => {
  const result = createApiKeySchema.safeParse({ name: "  My script  " });
  assert.equal(result.data?.name, "My script");
});

test("create key accepts a name of exactly 40 characters", () => {
  const result = createApiKeySchema.safeParse({ name: "a".repeat(40) });
  assert.equal(result.success, true);
});

test("create key rejects an empty name", () => {
  const result = createApiKeySchema.safeParse({ name: "" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["name"]);
});

test("create key rejects a name with only spaces", () => {
  const result = createApiKeySchema.safeParse({ name: "   " });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["name"]);
});

test("create key rejects a name longer than 40 characters", () => {
  const result = createApiKeySchema.safeParse({ name: "a".repeat(41) });
  assert.equal(result.success, false);
  assert.equal(result.error?.issues[0]?.message, "Between 1 and 40 characters");
});

test("create key rejects a missing or non-text name with the same message", () => {
  for (const body of [{}, { name: 123 }]) {
    const result = createApiKeySchema.safeParse(body);
    assert.equal(result.success, false);
    assert.equal(result.error?.issues[0]?.message, "Between 1 and 40 characters");
  }
});

// {id} in DELETE /api/me/api-keys/{id}: arrives as text, must become a positive integer

test("key id turns a numeric text into a number", () => {
  const result = apiKeyIdSchema.safeParse("12");
  assert.equal(result.data, 12);
});

test("key id rejects zero, negatives, decimals and text", () => {
  for (const id of ["0", "-3", "1.5", "abc", "", "012", " 12"]) {
    assert.equal(apiKeyIdSchema.safeParse(id).success, false, `"${id}" should be rejected`);
  }
});

test("key id accepts the largest id the database can store", () => {
  // ApiKey.id is a Postgres integer: at most 2147483647
  assert.equal(apiKeyIdSchema.safeParse("2147483647").success, true);
});

test("key id rejects an id larger than the database can store", () => {
  // Otherwise Prisma throws and the route answers 500 instead of 400
  const result = apiKeyIdSchema.safeParse("2147483648");
  assert.equal(result.success, false);
});
