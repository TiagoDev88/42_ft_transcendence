import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changePasswordFormSchema,
  changePasswordSchema,
  signInSchema,
  signUpFormSchema,
  signUpSchema,
  safeNextPath,
} from "../src/auth.js";

// Valid data: each test changes only ONE field, so you know what is being tested
const validSignUp = { username: "tiago_88", email: "tiago@example.com", password: "password123" };
const validSignIn = { email: "tiago@example.com", password: "password123" };

test("sign up accepts valid data", () => {
  const result = signUpSchema.safeParse(validSignUp);
  assert.equal(result.success, true);
});

test("sign up rejects a password shorter than 8 characters", () => {
  const result = signUpSchema.safeParse({ ...validSignUp, password: "1234567" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["password"]);
});

test("sign up rejects a password made only of spaces, which looks empty", () => {
  for (const password of [" ".repeat(8), "\t".repeat(8), " \n \n \n \n"]) {
    const result = signUpSchema.safeParse({ ...validSignUp, password });
    assert.equal(result.success, false, JSON.stringify(password));
    assert.deepEqual(result.error?.issues[0]?.path, ["password"]);
    assert.equal(result.error?.issues[0]?.message, "Use at least one character that is not a space");
  }
});

test("sign up accepts spaces inside a password with other characters", () => {
  for (const password of ["1        ", "  my favourite movie  "]) {
    const result = signUpSchema.safeParse({ ...validSignUp, password });
    assert.equal(result.success, true, JSON.stringify(password));
  }
});

test("sign up rejects a username with characters other than a-z, 0-9 and _", () => {
  const result = signUpSchema.safeParse({ ...validSignUp, username: "tiago!" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["username"]);
});

test("sign up rejects a username with capital letters", () => {
  const result = signUpSchema.safeParse({ ...validSignUp, username: "Tiago" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["username"]);
});

test("sign up rejects a username longer than 20 characters", () => {
  const result = signUpSchema.safeParse({ ...validSignUp, username: "a".repeat(21) });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["username"]);
});

test("sign up rejects an invalid email", () => {
  const result = signUpSchema.safeParse({ ...validSignUp, email: "tiago" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["email"]);
});

test("sign up form puts the mismatch error under confirmPassword", () => {
  const result = signUpFormSchema.safeParse({ ...validSignUp, confirmPassword: "password124" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["confirmPassword"]);
});

test("sign up drops confirmPassword, so it never reaches the server", () => {
  const result = signUpSchema.safeParse({ ...validSignUp, confirmPassword: "password123" });
  assert.equal(result.success, true);
  assert.equal("confirmPassword" in (result.data ?? {}), false);
});

test("sign in accepts any non-empty password", () => {
  const result = signInSchema.safeParse({ ...validSignIn, password: "1" });
  assert.equal(result.success, true);
});

test("sign in rejects an empty password", () => {
  const result = signInSchema.safeParse({ ...validSignIn, password: "" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["password"]);
});

const validChange = { currentPassword: "password123", newPassword: "newpassword123" };

test("change password accepts valid data", () => {
  const result = changePasswordSchema.safeParse(validChange);
  assert.equal(result.success, true);
});

test("change password rejects a new password shorter than 8 characters", () => {
  const result = changePasswordSchema.safeParse({ ...validChange, newPassword: "1234567" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["newPassword"]);
});

test("change password rejects a new password made only of spaces", () => {
  const result = changePasswordSchema.safeParse({ ...validChange, newPassword: " ".repeat(8) });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["newPassword"]);
});

test("sign in still accepts a password made only of spaces, so no existing user is locked out", () => {
  const result = signInSchema.safeParse({ ...validSignIn, password: " ".repeat(8) });
  assert.equal(result.success, true);
});

test("change password accepts any non-empty current password", () => {
  const result = changePasswordSchema.safeParse({ ...validChange, currentPassword: "1" });
  assert.equal(result.success, true);
});

test("change password rejects an empty current password", () => {
  const result = changePasswordSchema.safeParse({ ...validChange, currentPassword: "" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["currentPassword"]);
});

test("change password form puts the mismatch error under confirmPassword", () => {
  const result = changePasswordFormSchema.safeParse({ ...validChange, confirmPassword: "other123" });
  assert.equal(result.success, false);
  assert.deepEqual(result.error?.issues[0]?.path, ["confirmPassword"]);
});

test("change password drops confirmPassword, so it never reaches the server", () => {
  const result = changePasswordSchema.safeParse({ ...validChange, confirmPassword: "newpassword123" });
  assert.equal(result.success, true);
  assert.equal("confirmPassword" in (result.data ?? {}), false);
});

test("safeNextPath keeps a path of our own site", () => {
  assert.equal(safeNextPath("/discover?q=dune"), "/discover?q=dune");
});

test("safeNextPath sends anything else to /", () => {
  const unsafe = ["//evil.com", "/\\evil.com", "/\t/evil.com", "https://evil.com", "javascript:alert(1)", null, ""];
  for (const next of unsafe) {
    assert.equal(safeNextPath(next), "/", next);
  }
});
