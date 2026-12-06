import assert from "node:assert/strict";
import { test } from "node:test";
import { updateProfileSchema } from "../src/users.js";

test("an empty body is valid and changes nothing", () => {
  assert.deepEqual(updateProfileSchema.parse({}), {});
});

test("name is trimmed", () => {
  assert.equal(updateProfileSchema.parse({ name: "  Tiago  " }).name, "Tiago");
});

test("name rejects empty, only spaces and more than 50 characters", () => {
  for (const name of ["", "   ", "a".repeat(51)]) {
    assert.equal(updateProfileSchema.safeParse({ name }).success, false);
  }
});

test("username uses the sign up rule", () => {
  assert.equal(updateProfileSchema.safeParse({ username: "tiago_m" }).success, true);
  for (const username of ["ab", "Tiago", "tiago-m", "a".repeat(21)]) {
    assert.equal(updateProfileSchema.safeParse({ username }).success, false);
  }
});

test("an empty bio becomes null", () => {
  assert.equal(updateProfileSchema.parse({ bio: "" }).bio, null);
});

test("a bio of only spaces becomes null", () => {
  assert.equal(updateProfileSchema.parse({ bio: "   " }).bio, null);
});

test("bio is trimmed", () => {
  assert.equal(updateProfileSchema.parse({ bio: "  Hi  " }).bio, "Hi");
});

test("bio null is accepted (removes the bio)", () => {
  assert.equal(updateProfileSchema.parse({ bio: null }).bio, null);
});

test("bio accepts 160 characters and rejects 161", () => {
  assert.equal(updateProfileSchema.safeParse({ bio: "a".repeat(160) }).success, true);
  assert.equal(updateProfileSchema.safeParse({ bio: "a".repeat(161) }).success, false);
});

test("errors use the contract messages", () => {
  const result = updateProfileSchema.safeParse({ name: "", bio: "a".repeat(161) });
  const messages = result.error?.issues.map((issue) => issue.message);
  assert.deepEqual(messages, ["Between 1 and 50 characters", "At most 160 characters"]);
});
