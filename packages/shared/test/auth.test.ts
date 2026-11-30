import assert from "node:assert/strict";
import { test } from "node:test";
import { signInSchema, signUpFormSchema, signUpSchema } from "../src/auth.js";

// Valid data: each test changes only ONE field, so you know what is being tested
const validSignUp = { username: "tiago_88", email: "tiago@example.com", password: "password123" };

test("sign up accepts valid data", () => {
  const result = signUpSchema.safeParse(validSignUp);
  assert.equal(result.success, true);
});

test("sign up rejects a password shorter than 8 characters", () => {
  const result = signUpSchema.safeParse({ ...validSignUp, password: "1234567" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["password"]);
});

test.todo("sign up rejects a username with characters other than a-z, 0-9 and _", () => {
  // username: "tiago!"
});

test.todo("sign up rejects a username longer than 20 characters", () => {
  // dica: "a".repeat(21)
});

test.todo("sign up form puts the mismatch error under confirmPassword", () => {
  // usa o signUpFormSchema e confirmPassword diferente
});

test.todo("sign in accepts any non-empty password", () => {
  // password: "1"  ← este vai FALHAR com o teu código atual
});

test.todo("sign in rejects an empty password", () => {
  // password: ""
});
